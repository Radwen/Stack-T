ALTER TABLE public.access_requests
ADD COLUMN IF NOT EXISTS reviewer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_access_requests_reviewer_id
  ON public.access_requests(reviewer_id);
