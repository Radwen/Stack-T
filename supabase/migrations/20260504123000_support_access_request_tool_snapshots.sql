ALTER TABLE public.access_requests
ADD COLUMN IF NOT EXISTS tool_name TEXT,
ADD COLUMN IF NOT EXISTS tool_category TEXT,
ADD COLUMN IF NOT EXISTS lifecycle_request_id UUID REFERENCES public.lifecycle_requests(id) ON DELETE SET NULL,
ALTER COLUMN tool_id DROP NOT NULL,
DROP CONSTRAINT IF EXISTS access_requests_tool_id_fkey,
ADD CONSTRAINT access_requests_tool_id_fkey
  FOREIGN KEY (tool_id)
  REFERENCES public.tools(id)
  ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_access_requests_status ON public.access_requests(status);
CREATE INDEX IF NOT EXISTS idx_access_requests_requested_at ON public.access_requests(requested_at);
CREATE INDEX IF NOT EXISTS idx_access_requests_lifecycle_request_id ON public.access_requests(lifecycle_request_id);
