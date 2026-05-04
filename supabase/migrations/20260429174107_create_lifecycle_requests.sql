CREATE TABLE IF NOT EXISTS public.lifecycle_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  mode TEXT NOT NULL CHECK (mode IN ('onboarding', 'offboarding')),
  target_first_name TEXT,
  target_last_name TEXT,
  target_personal_email TEXT,
  target_work_email TEXT,
  target_role TEXT,
  team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  effective_date DATE,
  status TEXT NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared', 'running', 'completed', 'failed', 'blocked', 'cancelled')),
  selected_tool_count INTEGER NOT NULL DEFAULT 0 CHECK (selected_tool_count >= 0),
  executable_tool_count INTEGER NOT NULL DEFAULT 0 CHECK (executable_tool_count >= 0),
  manual_tool_count INTEGER NOT NULL DEFAULT 0 CHECK (manual_tool_count >= 0),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lifecycle_request_tools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lifecycle_request_id UUID NOT NULL REFERENCES public.lifecycle_requests(id) ON DELETE CASCADE,
  integration_id TEXT NOT NULL,
  integration_name TEXT NOT NULL,
  capability_key TEXT NOT NULL,
  capability_status TEXT NOT NULL CHECK (capability_status IN ('live', 'partial', 'planned', 'unavailable')),
  action_label TEXT NOT NULL,
  is_executable BOOLEAN NOT NULL DEFAULT false,
  execution_status TEXT NOT NULL DEFAULT 'prepared' CHECK (
    execution_status IN ('prepared', 'manual_required', 'running', 'succeeded', 'failed', 'blocked', 'skipped')
  ),
  execution_detail TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (lifecycle_request_id, integration_id)
);

CREATE TABLE IF NOT EXISTS public.lifecycle_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lifecycle_request_id UUID NOT NULL REFERENCES public.lifecycle_requests(id) ON DELETE CASCADE,
  lifecycle_request_tool_id UUID REFERENCES public.lifecycle_request_tools(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'request_prepared',
      'tool_prepared',
      'status_changed',
      'manual_required',
      'execution_succeeded',
      'execution_failed',
      'execution_blocked',
      'access_request_approved',
      'manual_follow_up_created'
    )
  ),
  status TEXT NOT NULL DEFAULT 'info' CHECK (status IN ('info', 'success', 'warning', 'error')),
  message TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lifecycle_requests_created_by
  ON public.lifecycle_requests(created_by);

CREATE INDEX IF NOT EXISTS idx_lifecycle_requests_team_id
  ON public.lifecycle_requests(team_id);

CREATE INDEX IF NOT EXISTS idx_lifecycle_requests_status
  ON public.lifecycle_requests(status);

CREATE INDEX IF NOT EXISTS idx_lifecycle_request_tools_request_id
  ON public.lifecycle_request_tools(lifecycle_request_id);

CREATE INDEX IF NOT EXISTS idx_lifecycle_events_request_id
  ON public.lifecycle_events(lifecycle_request_id, created_at DESC);

ALTER TABLE public.lifecycle_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lifecycle_request_tools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lifecycle_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Lifecycle requests are visible to owners and operators"
  ON public.lifecycle_requests FOR SELECT
  TO authenticated
  USING (created_by = auth.uid() OR public.is_admin_or_manager(auth.uid()));

CREATE POLICY "Users can prepare lifecycle requests"
  ON public.lifecycle_requests FOR INSERT
  TO authenticated
  WITH CHECK (created_by = auth.uid() OR public.is_admin_or_manager(auth.uid()));

CREATE POLICY "Lifecycle requests are editable by owners and operators"
  ON public.lifecycle_requests FOR UPDATE
  TO authenticated
  USING (created_by = auth.uid() OR public.is_admin_or_manager(auth.uid()))
  WITH CHECK (created_by = auth.uid() OR public.is_admin_or_manager(auth.uid()));

CREATE POLICY "Lifecycle requests are deletable by owners and operators"
  ON public.lifecycle_requests FOR DELETE
  TO authenticated
  USING (created_by = auth.uid() OR public.is_admin_or_manager(auth.uid()));

CREATE POLICY "Lifecycle tools are visible with their request"
  ON public.lifecycle_request_tools FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.lifecycle_requests lr
      WHERE lr.id = lifecycle_request_tools.lifecycle_request_id
        AND (lr.created_by = auth.uid() OR public.is_admin_or_manager(auth.uid()))
    )
  );

CREATE POLICY "Lifecycle tools can be added by request owners and operators"
  ON public.lifecycle_request_tools FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.lifecycle_requests lr
      WHERE lr.id = lifecycle_request_tools.lifecycle_request_id
        AND (lr.created_by = auth.uid() OR public.is_admin_or_manager(auth.uid()))
    )
  );

CREATE POLICY "Lifecycle tools are editable by request owners and operators"
  ON public.lifecycle_request_tools FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.lifecycle_requests lr
      WHERE lr.id = lifecycle_request_tools.lifecycle_request_id
        AND (lr.created_by = auth.uid() OR public.is_admin_or_manager(auth.uid()))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.lifecycle_requests lr
      WHERE lr.id = lifecycle_request_tools.lifecycle_request_id
        AND (lr.created_by = auth.uid() OR public.is_admin_or_manager(auth.uid()))
    )
  );

CREATE POLICY "Lifecycle tools are deletable by request owners and operators"
  ON public.lifecycle_request_tools FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.lifecycle_requests lr
      WHERE lr.id = lifecycle_request_tools.lifecycle_request_id
        AND (lr.created_by = auth.uid() OR public.is_admin_or_manager(auth.uid()))
    )
  );

CREATE POLICY "Lifecycle events are visible with their request"
  ON public.lifecycle_events FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.lifecycle_requests lr
      WHERE lr.id = lifecycle_events.lifecycle_request_id
        AND (lr.created_by = auth.uid() OR public.is_admin_or_manager(auth.uid()))
    )
  );

CREATE POLICY "Lifecycle events can be appended by request owners and operators"
  ON public.lifecycle_events FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.lifecycle_requests lr
      WHERE lr.id = lifecycle_events.lifecycle_request_id
        AND (lr.created_by = auth.uid() OR public.is_admin_or_manager(auth.uid()))
    )
  );

DROP TRIGGER IF EXISTS update_lifecycle_requests_updated_at ON public.lifecycle_requests;
CREATE TRIGGER update_lifecycle_requests_updated_at
  BEFORE UPDATE ON public.lifecycle_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_lifecycle_request_tools_updated_at ON public.lifecycle_request_tools;
CREATE TRIGGER update_lifecycle_request_tools_updated_at
  BEFORE UPDATE ON public.lifecycle_request_tools
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
