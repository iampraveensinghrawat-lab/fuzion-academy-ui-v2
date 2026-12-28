-- Multi-Tenant Admin-Only Expense & Profit Tracker
-- Strict academy_id isolation + Admin/Owner-only RLS + server-side monthly profit summary RPC.

-- 1. Helper: check if authenticated user is an admin/owner of their academy
CREATE OR REPLACE FUNCTION public.current_user_is_academy_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_accounts ua
    WHERE ua.id::text = (SELECT auth.uid())::text
      AND LOWER(COALESCE(ua.role::text, '')) IN ('admin', 'owner')
  );
$$;

-- 2. academy_expenses table
CREATE TABLE IF NOT EXISTS public.academy_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  category text NOT NULL,
  title text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  billing_month text GENERATED ALWAYS AS (
    EXTRACT(YEAR FROM expense_date)::int::text
    || '-'
    || LPAD(EXTRACT(MONTH FROM expense_date)::int::text, 2, '0')
  ) STORED,
  payment_mode text NOT NULL DEFAULT 'UPI'
    CHECK (payment_mode IN ('UPI', 'Cash', 'Bank Transfer', 'Card')),
  is_recurring boolean NOT NULL DEFAULT false,
  receipt_url text,
  notes text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_academy_expenses_academy_month
  ON public.academy_expenses(academy_id, billing_month);
CREATE INDEX IF NOT EXISTS idx_academy_expenses_academy_recurring
  ON public.academy_expenses(academy_id, billing_month)
  WHERE is_recurring = true;

-- 3. Strict Admin/Owner-only Row-Level Security (RLS)
ALTER TABLE public.academy_expenses ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'academy_expenses' AND policyname = 'admin_select_academy_expenses'
  ) THEN
    CREATE POLICY admin_select_academy_expenses ON public.academy_expenses
      FOR SELECT TO authenticated
      USING (
        academy_id = public.current_user_academy_id()
        AND public.current_user_is_academy_admin()
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'academy_expenses' AND policyname = 'admin_insert_academy_expenses'
  ) THEN
    CREATE POLICY admin_insert_academy_expenses ON public.academy_expenses
      FOR INSERT TO authenticated
      WITH CHECK (
        academy_id = public.current_user_academy_id()
        AND public.current_user_is_academy_admin()
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'academy_expenses' AND policyname = 'admin_update_academy_expenses'
  ) THEN
    CREATE POLICY admin_update_academy_expenses ON public.academy_expenses
      FOR UPDATE TO authenticated
      USING (
        academy_id = public.current_user_academy_id()
        AND public.current_user_is_academy_admin()
      )
      WITH CHECK (
        academy_id = public.current_user_academy_id()
        AND public.current_user_is_academy_admin()
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'academy_expenses' AND policyname = 'admin_delete_academy_expenses'
  ) THEN
    CREATE POLICY admin_delete_academy_expenses ON public.academy_expenses
      FOR DELETE TO authenticated
      USING (
        academy_id = public.current_user_academy_id()
        AND public.current_user_is_academy_admin()
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'academy_expenses' AND policyname = 'service_role_all_academy_expenses'
  ) THEN
    CREATE POLICY service_role_all_academy_expenses ON public.academy_expenses
      FOR ALL TO service_role
      USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 4. Server-side Monthly Profit Summary RPC
CREATE OR REPLACE FUNCTION public.get_monthly_profit_summary(
  p_academy_id uuid,
  p_billing_month text
)
RETURNS TABLE (
  total_fees_collected numeric(12,2),
  total_expenses numeric(12,2),
  net_profit numeric(12,2),
  profit_margin_pct numeric(6,2)
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_fees numeric(12,2) := 0;
  v_expenses numeric(12,2) := 0;
  v_net numeric(12,2) := 0;
  v_margin numeric(6,2) := 0;
BEGIN
  SELECT COALESCE(SUM(fp.amount_inr), 0)::numeric(12,2)
  INTO v_fees
  FROM public.fee_payments fp
  WHERE fp.academy_id = p_academy_id
    AND fp.status = 'verified'
    AND (
      EXTRACT(YEAR FROM COALESCE(fp.verified_at, fp.created_at) AT TIME ZONE 'Asia/Kolkata')::int::text
      || '-'
      || LPAD(EXTRACT(MONTH FROM COALESCE(fp.verified_at, fp.created_at) AT TIME ZONE 'Asia/Kolkata')::int::text, 2, '0')
    ) = p_billing_month;

  SELECT COALESCE(SUM(ae.amount), 0)::numeric(12,2)
  INTO v_expenses
  FROM public.academy_expenses ae
  WHERE ae.academy_id = p_academy_id
    AND ae.billing_month = p_billing_month;

  v_net := (v_fees - v_expenses)::numeric(12,2);
  IF v_fees > 0 THEN
    v_margin := ROUND((v_net / v_fees) * 100, 2)::numeric(6,2);
  ELSE
    v_margin := 0;
  END IF;

  RETURN QUERY SELECT v_fees, v_expenses, v_net, v_margin;
END;
$$;
