-- Fix: contracts SELECT policy did not allow team members to view shared contracts.
-- The team_id column and team-aware INSERT/UPDATE policies were added in
-- 20260308143000_add_contract_team_assignment.sql but the SELECT policy was never updated.

DROP POLICY IF EXISTS "Users can view their own contracts" ON public.contracts;

CREATE POLICY "Users can view their own or team contracts"
  ON public.contracts FOR SELECT
  USING (
    auth.uid() = user_id
    OR (
      team_id IS NOT NULL
      AND (
        public.is_team_member(auth.uid(), team_id)
        OR public.is_admin_or_manager(auth.uid())
      )
    )
  );
