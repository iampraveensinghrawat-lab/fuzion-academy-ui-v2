-- Super Admin B2B Coaching-Owner Leads & Follow-Up CRM
-- Strictly locked to service_role (zero access from any coaching center / authenticated / anon client).

CREATE TABLE IF NOT EXISTS public.saas_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_name text NOT NULL,
  coaching_name text NOT NULL,
  phone text NOT NULL,
  email text,
  city text,
  niche text DEFAULT 'Spoken English & IELTS',
  estimated_students integer CHECK (estimated_students IS NULL OR estimated_students >= 0),
  estimated_teachers integer CHECK (estimated_teachers IS NULL OR estimated_teachers >= 0),
  student_size_label text,
  source text NOT NULL DEFAULT 'Website Demo',
  stage text NOT NULL DEFAULT 'new'
    CHECK (stage IN ('new', 'contacted', 'demo_scheduled', 'proposal_sent', 'negotiation', 'won', 'lost')),
  temperature text NOT NULL DEFAULT 'warm'
    CHECK (temperature IN ('hot', 'warm', 'cold')),
  target_plan text NOT NULL DEFAULT 'pro',
  expected_mrr_inr numeric(12,2) NOT NULL DEFAULT 2999 CHECK (expected_mrr_inr >= 0),
  next_followup_at timestamptz,
  demo_scheduled_at timestamptz,
  lost_reason text,
  notes text,
  converted_academy_id uuid REFERENCES public.academies(id) ON DELETE SET NULL,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_saas_leads_stage_followup
  ON public.saas_leads(stage, next_followup_at);
CREATE INDEX IF NOT EXISTS idx_saas_leads_created_at
  ON public.saas_leads(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_saas_leads_phone_lower
  ON public.saas_leads(LOWER(phone));

CREATE TABLE IF NOT EXISTS public.saas_lead_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.saas_leads(id) ON DELETE CASCADE,
  type text NOT NULL
    CHECK (type IN ('call', 'whatsapp', 'demo', 'note', 'stage_change', 'system')),
  summary text NOT NULL,
  actor_email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_saas_lead_activities_lead_created
  ON public.saas_lead_activities(lead_id, created_at DESC);

ALTER TABLE public.saas_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_lead_activities ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'saas_leads' AND policyname = 'service_role_all_saas_leads'
  ) THEN
    CREATE POLICY service_role_all_saas_leads ON public.saas_leads
      FOR ALL TO service_role
      USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'saas_lead_activities' AND policyname = 'service_role_all_saas_lead_activities'
  ) THEN
    CREATE POLICY service_role_all_saas_lead_activities ON public.saas_lead_activities
      FOR ALL TO service_role
      USING (true) WITH CHECK (true);
  END IF;
END $$;
