-- Tighten legacy broad policies that survived earlier hardening migrations.
-- Keep global workflow action catalog readability for authenticated users,
-- but avoid USING (true) on public tables so the final RLS state is explicit.

DROP POLICY IF EXISTS "Admins can view all requests"
  ON public.access_requests;

CREATE POLICY "Admins and managers can view all access requests"
  ON public.access_requests FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE profiles.user_id = (select auth.uid())
        AND profiles.role IN ('admin', 'manager')
    )
  );

DROP POLICY IF EXISTS "Anyone can view workflow actions"
  ON public.workflow_actions;

DROP POLICY IF EXISTS "Workflow actions are readable by authenticated users"
  ON public.workflow_actions;

CREATE POLICY "Authenticated users can view workflow action catalog"
  ON public.workflow_actions FOR SELECT
  TO authenticated
  USING ((select auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Workflow steps are readable by authenticated users"
  ON public.workflow_steps;
