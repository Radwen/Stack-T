import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isDevAuthBypassEnabled } from "@/lib/devAuth";
import {
  BillingTool,
  BillingToolRow,
  getSeatWasteRecommendations,
  mapBillingTool,
  summarizeBillingDataQuality,
  summarizeBillingTools,
  summarizeCategorySpend,
  summarizeTeamSpend,
  summarizeTeamSpendDrilldown,
  validateBillingToolInput,
} from "@/lib/billingCalculations";
import { useAuth } from "./useAuth";

export type { BillingTool } from "@/lib/billingCalculations";

interface ToolRow extends BillingToolRow {
  id: string;
  name: string;
  category: string;
  is_active: boolean | null;
}

export interface BillingTeam {
  id: string;
  name: string;
}

export interface BillingContract {
  id: string;
  contractLabel: string;
  toolName: string;
  vendorName: string | null;
  endDate: string | null;
  noticeDeadline: string | null;
  teamId: string | null;
}

export interface BillingToolInput {
  id?: string;
  name: string;
  category: string;
  monthlyCost: number;
  totalSeats: number;
  usedSeats: number;
  renewalDate: string;
  ownerEmail: string;
  teamId: string;
  linkedContractId: string;
  costAllocationPercent: number;
}

export function useBillingOverview() {
  const { user } = useAuth();
  const [tools, setTools] = useState<BillingTool[]>([]);
  const [teams, setTeams] = useState<BillingTeam[]>([]);
  const [contracts, setContracts] = useState<BillingContract[]>([]);
  const [isLoading, setIsLoading] = useState(!isDevAuthBypassEnabled);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchBillingOverview = useCallback(async () => {
    if (!user) {
      setTools([]);
      setIsLoading(false);
      return;
    }

    if (isDevAuthBypassEnabled) {
      setTools([]);
      setError("Connect Supabase Auth to load real billing data from the tools table.");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const { data, error: toolsError } = await supabase
        .from("tools")
        .select("id, name, category, is_active, monthly_cost, total_seats, used_seats, currency, billing_source, cost_allocation_percent, renewal_date, owner_email, team_id, linked_contract_id, teams(name), contracts(contract_label, notice_deadline, end_date)")
        .eq("is_active", true)
        .order("monthly_cost", { ascending: false });

      if (toolsError) {
        throw toolsError;
      }

      setTools(((data ?? []) as ToolRow[]).map((row) => mapBillingTool(row)));

      const { data: teamsData } = await supabase
        .from("teams")
        .select("id, name")
        .order("name", { ascending: true });

      setTeams((teamsData ?? []).map((team) => ({ id: team.id, name: team.name })));

      const { data: contractsData } = await supabase
        .from("contracts")
        .select("id, contract_label, tool_name, vendor_name, end_date, notice_deadline, team_id")
        .eq("status", "active")
        .order("end_date", { ascending: true });

      setContracts((contractsData ?? []).map((contract) => ({
        id: contract.id,
        contractLabel: contract.contract_label,
        toolName: contract.tool_name,
        vendorName: contract.vendor_name,
        endDate: contract.end_date,
        noticeDeadline: contract.notice_deadline,
        teamId: contract.team_id,
      })));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to load billing data";
      setError(message);
      setTools([]);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void fetchBillingOverview();
  }, [fetchBillingOverview]);

  const summary = useMemo(() => summarizeBillingTools(tools), [tools]);

  const dataQuality = useMemo(() => summarizeBillingDataQuality(tools), [tools]);

  const categorySpend = useMemo(() => summarizeCategorySpend(tools), [tools]);

  const upcomingRenewals = useMemo(() => (
    tools
      .filter((tool) => tool.daysUntilRenewal !== null && tool.renewalWindow !== "later")
      .sort((a, b) => (a.daysUntilRenewal ?? 9999) - (b.daysUntilRenewal ?? 9999))
  ), [tools]);

  const teamSpend = useMemo(() => summarizeTeamSpend(tools), [tools]);

  const teamSpendDrilldown = useMemo(() => summarizeTeamSpendDrilldown(tools), [tools]);

  const seatWasteRecommendations = useMemo(() => getSeatWasteRecommendations(tools), [tools]);

  const saveBillingTool = useCallback(async (input: BillingToolInput) => {
    const validationError = validateBillingToolInput(input);
    if (validationError) {
      return { success: false as const, error: validationError };
    }

    if (!user) {
      return { success: false as const, error: "Not authenticated" };
    }

    if (isDevAuthBypassEnabled) {
      return {
        success: false as const,
        error: "Connect Supabase Auth before saving billing data.",
      };
    }

    setIsSaving(true);
    setError(null);

    const selectedContract = contracts.find((contract) => contract.id === input.linkedContractId);
    const payload = {
      name: input.name.trim(),
      category: input.category.trim() || "Autre",
      is_active: true,
      monthly_cost: Math.max(0, input.monthlyCost),
      total_seats: Math.max(0, Math.trunc(input.totalSeats)),
      used_seats: Math.max(0, Math.trunc(input.usedSeats)),
      renewal_date: input.renewalDate || selectedContract?.endDate || null,
      owner_email: input.ownerEmail.trim() || null,
      team_id: input.teamId || selectedContract?.teamId || null,
      linked_contract_id: input.linkedContractId || null,
      cost_allocation_percent: Math.min(100, Math.max(0, input.costAllocationPercent)),
      currency: "EUR",
      billing_source: input.linkedContractId ? "contract" : "manual",
    };

    try {
      if (input.id) {
        const { error: updateError } = await supabase
          .from("tools")
          .update(payload)
          .eq("id", input.id);

        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase
          .from("tools")
          .insert({
            ...payload,
            user_id: user.id,
          });

        if (insertError) throw insertError;
      }

      await fetchBillingOverview();
      return { success: true as const };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to save billing data";
      setError(message);
      return { success: false as const, error: message };
    } finally {
      setIsSaving(false);
    }
  }, [contracts, fetchBillingOverview, user]);

  return {
    tools,
    teams,
    contracts,
    summary,
    dataQuality,
    categorySpend,
    upcomingRenewals,
    teamSpend,
    teamSpendDrilldown,
    seatWasteRecommendations,
    isLoading,
    isSaving,
    error,
    refetch: fetchBillingOverview,
    saveBillingTool,
  };
}
