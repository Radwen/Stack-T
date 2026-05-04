ALTER TABLE public.access_requests
ADD COLUMN IF NOT EXISTS decision_note TEXT;
