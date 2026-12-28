-- Multi-Tenant Online Fee Collection & Auto-Receipts Schema
-- Enforces strict academy_id isolation and atomic per-academy sequential receipt counters.

-- 1. Add fee_collection_enabled toggle to academy_feature_flags
ALTER TABLE IF EXISTS public.academy_feature_flags
  ADD COLUMN IF NOT EXISTS fee_collection_enabled boolean NOT NULL DEFAULT false;

-- Enable by default on flagship/pro centers (or existing Fuzion flagship)
UPDATE public.academy_feature_flags aff
SET fee_collection_enabled = true
FROM public.academies a
WHERE aff.academy_id = a.id
  AND a.plan IN ('flagship', 'pro', 'whitelabel');

-- 2. Fee Invoices table
CREATE TABLE IF NOT EXISTS public.fee_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  student_id text NOT NULL,
  student_name text NOT NULL,
  student_code text,
  batch text,
  title text NOT NULL,
  amount_inr numeric(12,2) NOT NULL CHECK (amount_inr > 0),
  paid_amount_inr numeric(12,2) NOT NULL DEFAULT 0 CHECK (paid_amount_inr >= 0),
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'unpaid'
    CHECK (status IN ('unpaid', 'pending_verification', 'paid', 'partial', 'cancelled')),
  notes text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fee_invoices_academy_id ON public.fee_invoices(academy_id);
CREATE INDEX IF NOT EXISTS idx_fee_invoices_academy_student ON public.fee_invoices(academy_id, student_id);
CREATE INDEX IF NOT EXISTS idx_fee_invoices_academy_status ON public.fee_invoices(academy_id, status);

-- 3. Fee Payments & Verified Receipts table
CREATE TABLE IF NOT EXISTS public.fee_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  invoice_id uuid REFERENCES public.fee_invoices(id) ON DELETE SET NULL,
  student_id text NOT NULL,
  student_code text,
  student_name text NOT NULL,
  amount_inr numeric(12,2) NOT NULL CHECK (amount_inr > 0),
  method text NOT NULL DEFAULT 'UPI'
    CHECK (method IN ('UPI', 'Cash', 'Bank Transfer', 'Cheque')),
  utr_reference text,
  proof_url text,
  note text,
  status text NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'verified', 'rejected')),
  receipt_number text,
  submitted_by text,
  verified_by text,
  verified_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fee_payments_academy_id ON public.fee_payments(academy_id);
CREATE INDEX IF NOT EXISTS idx_fee_payments_academy_status ON public.fee_payments(academy_id, status);
CREATE INDEX IF NOT EXISTS idx_fee_payments_academy_student ON public.fee_payments(academy_id, student_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_fee_payments_unique_utr_per_academy
  ON public.fee_payments(academy_id, UPPER(utr_reference))
  WHERE utr_reference IS NOT NULL AND status <> 'rejected';
CREATE UNIQUE INDEX IF NOT EXISTS idx_fee_payments_unique_receipt_per_academy
  ON public.fee_payments(academy_id, receipt_number)
  WHERE receipt_number IS NOT NULL;

-- 4. Atomic Per-Academy Sequential Receipt Counters
CREATE TABLE IF NOT EXISTS public.academy_receipt_counters (
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  year integer NOT NULL,
  last_seq integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (academy_id, year)
);

CREATE OR REPLACE FUNCTION public.next_academy_receipt_seq(
  p_academy_id uuid,
  p_year integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_next integer;
BEGIN
  INSERT INTO public.academy_receipt_counters (academy_id, year, last_seq, updated_at)
  VALUES (p_academy_id, p_year, 1, now())
  ON CONFLICT (academy_id, year)
  DO UPDATE SET
    last_seq = public.academy_receipt_counters.last_seq + 1,
    updated_at = now()
  RETURNING last_seq INTO v_next;

  RETURN v_next;
END;
$$;

-- 5. Enable Row Level Security (RLS) on all new tables
ALTER TABLE public.fee_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_receipt_counters ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fee_invoices' AND policyname = 'tenant_isolation_fee_invoices_select'
  ) THEN
    CREATE POLICY tenant_isolation_fee_invoices_select ON public.fee_invoices
      FOR SELECT TO authenticated
      USING (academy_id = public.current_user_academy_id());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fee_invoices' AND policyname = 'tenant_isolation_fee_invoices_all_service'
  ) THEN
    CREATE POLICY tenant_isolation_fee_invoices_all_service ON public.fee_invoices
      FOR ALL TO service_role
      USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fee_payments' AND policyname = 'tenant_isolation_fee_payments_select'
  ) THEN
    CREATE POLICY tenant_isolation_fee_payments_select ON public.fee_payments
      FOR SELECT TO authenticated
      USING (academy_id = public.current_user_academy_id());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fee_payments' AND policyname = 'tenant_isolation_fee_payments_all_service'
  ) THEN
    CREATE POLICY tenant_isolation_fee_payments_all_service ON public.fee_payments
      FOR ALL TO service_role
      USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'academy_receipt_counters' AND policyname = 'tenant_isolation_receipt_counters_service'
  ) THEN
    CREATE POLICY tenant_isolation_receipt_counters_service ON public.academy_receipt_counters
      FOR ALL TO service_role
      USING (true) WITH CHECK (true);
  END IF;
END $$;
