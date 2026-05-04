ALTER TABLE public.tools
ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'EUR',
ADD COLUMN IF NOT EXISTS billing_source TEXT NOT NULL DEFAULT 'manual' CHECK (billing_source IN ('manual', 'api', 'contract', 'invoice')),
ADD COLUMN IF NOT EXISTS renewal_date DATE,
ADD COLUMN IF NOT EXISTS owner_email TEXT,
ADD COLUMN IF NOT EXISTS team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS linked_contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS cost_allocation_percent DECIMAL(5,2) NOT NULL DEFAULT 100 CHECK (
  cost_allocation_percent >= 0
  AND cost_allocation_percent <= 100
);

CREATE INDEX IF NOT EXISTS idx_tools_team_id ON public.tools(team_id);
CREATE INDEX IF NOT EXISTS idx_tools_renewal_date ON public.tools(renewal_date);
CREATE INDEX IF NOT EXISTS idx_tools_linked_contract_id ON public.tools(linked_contract_id);
