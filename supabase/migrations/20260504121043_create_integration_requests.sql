CREATE TABLE IF NOT EXISTS public.integration_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  integration_id TEXT NOT NULL,
  integration_name TEXT NOT NULL,
  category TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'planned'
    CHECK (priority IN ('live', 'next', 'planned')),
  connection TEXT NOT NULL DEFAULT 'planned'
    CHECK (connection IN ('oauth', 'api_key', 'planned')),
  requested_capabilities TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'reviewing', 'planned', 'declined', 'shipped')),
  notes TEXT,
  request_count INTEGER NOT NULL DEFAULT 1 CHECK (request_count >= 1),
  last_requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, integration_id)
);

ALTER TABLE public.integration_requests ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.integration_requests IS
  'Per-user connector demand tracking for planned and next-wave integrations. Stores roadmap intent only, never OAuth tokens, API keys, invoices, or vendor credentials.';

CREATE INDEX IF NOT EXISTS idx_integration_requests_user_id
  ON public.integration_requests(user_id);

CREATE INDEX IF NOT EXISTS idx_integration_requests_integration_id
  ON public.integration_requests(integration_id);

CREATE INDEX IF NOT EXISTS idx_integration_requests_status
  ON public.integration_requests(status);

DROP POLICY IF EXISTS "Users can view their own integration requests"
  ON public.integration_requests;

CREATE POLICY "Users can view their own integration requests"
  ON public.integration_requests FOR SELECT
  TO authenticated
  USING ((select auth.uid()) IS NOT NULL AND (select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can create their own integration requests"
  ON public.integration_requests;

CREATE POLICY "Users can create their own integration requests"
  ON public.integration_requests FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) IS NOT NULL AND (select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update their own integration requests"
  ON public.integration_requests;

CREATE POLICY "Users can update their own integration requests"
  ON public.integration_requests FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) IS NOT NULL AND (select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) IS NOT NULL AND (select auth.uid()) = user_id);

DROP TRIGGER IF EXISTS update_integration_requests_updated_at
  ON public.integration_requests;

CREATE TRIGGER update_integration_requests_updated_at
  BEFORE UPDATE ON public.integration_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
