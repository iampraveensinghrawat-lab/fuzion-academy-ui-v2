-- Center Activity Planner, Registrations, Photo-Gated Closure & Center Gallery

ALTER TABLE public.academy_feature_flags
  ADD COLUMN IF NOT EXISTS activity_planner_enabled boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.center_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  activity_type text NOT NULL CHECK (
    activity_type IN (
      'competition',
      'test',
      'mock_interview',
      'exam_prep',
      'extra_class',
      'workshop'
    )
  ),
  target_batch text NOT NULL DEFAULT 'All Batches',
  event_date date NOT NULL,
  start_time text,
  end_time text,
  venue text,
  max_seats integer CHECK (max_seats IS NULL OR max_seats > 0),
  registration_deadline timestamptz,
  status text NOT NULL DEFAULT 'scheduled' CHECK (
    status IN ('scheduled', 'closed', 'cancelled')
  ),
  first_place_student_id text,
  first_place_student_name text,
  second_place_student_id text,
  second_place_student_name text,
  closure_notes text,
  closed_at timestamptz,
  closed_by text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_center_activities_academy_date
  ON public.center_activities (academy_id, event_date DESC);

CREATE TABLE IF NOT EXISTS public.activity_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  activity_id uuid NOT NULL REFERENCES public.center_activities(id) ON DELETE CASCADE,
  student_id text NOT NULL,
  student_code text,
  student_name text NOT NULL,
  student_email text,
  batch_name text,
  attended boolean NOT NULL DEFAULT false,
  placement text CHECK (placement IS NULL OR placement IN ('1st', '2nd')),
  xp_awarded integer NOT NULL DEFAULT 0,
  registered_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (activity_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_activity_registrations_academy_activity
  ON public.activity_registrations (academy_id, activity_id);

CREATE TABLE IF NOT EXISTS public.center_gallery_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  activity_id uuid REFERENCES public.center_activities(id) ON DELETE SET NULL,
  album_category text NOT NULL CHECK (
    album_category IN (
      'activity_participants',
      'activity_winners',
      'internal_event',
      'promotion'
    )
  ),
  album_title text NOT NULL,
  caption text,
  event_date date NOT NULL DEFAULT CURRENT_DATE,
  storage_path text NOT NULL,
  image_url text NOT NULL,
  is_public_promo boolean NOT NULL DEFAULT false,
  uploaded_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_center_gallery_items_academy_category
  ON public.center_gallery_items (academy_id, album_category, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_center_gallery_items_academy_activity
  ON public.center_gallery_items (academy_id, activity_id);

ALTER TABLE public.center_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.center_gallery_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "center_activities_service_role_all" ON public.center_activities;
CREATE POLICY "center_activities_service_role_all"
  ON public.center_activities
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "activity_registrations_service_role_all" ON public.activity_registrations;
CREATE POLICY "activity_registrations_service_role_all"
  ON public.activity_registrations
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "center_gallery_items_service_role_all" ON public.center_gallery_items;
CREATE POLICY "center_gallery_items_service_role_all"
  ON public.center_gallery_items
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
