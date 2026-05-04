export type RenewalWindow = "overdue" | "30" | "60" | "90" | "later" | null;
export type RenewalDateSource = "manual" | "contract" | "missing" | "conflict";

export interface BillingTool {
  id: string;
  name: string;
  category: string;
  currency: string;
  monthlyCost: number;
  annualCost: number;
  totalSeats: number;
  usedSeats: number;
  unusedSeats: number;
  utilizationRate: number;
  costPerSeat: number | null;
  unusedSeatCost: number;
  costAllocationPercent: number;
  allocatedMonthlyCost: number;
  renewalDate: string | null;
  manualRenewalDate: string | null;
  contractEndDate: string | null;
  renewalDateSource: RenewalDateSource;
  hasRenewalDateConflict: boolean;
  linkedContractId: string | null;
  linkedContractLabel: string | null;
  contractNoticeDeadline: string | null;
  daysUntilRenewal: number | null;
  renewalWindow: RenewalWindow;
  ownerEmail: string | null;
  teamId: string | null;
  teamName: string | null;
  dataSource: "manual" | "api" | "contract" | "invoice";
}

export interface BillingToolRow {
  id: string;
  name: string;
  category: string;
  monthly_cost: number | null;
  total_seats: number | null;
  used_seats: number | null;
  currency: string | null;
  billing_source: string | null;
  cost_allocation_percent: number | null;
  renewal_date: string | null;
  owner_email: string | null;
  team_id: string | null;
  linked_contract_id: string | null;
  teams?: {
    name: string | null;
  } | null;
  contracts?: {
    contract_label: string | null;
    notice_deadline: string | null;
    end_date: string | null;
  } | null;
}

export interface BillingSummary {
  monthlySpend: number;
  annualSpend: number;
  totalSeats: number;
  usedSeats: number;
  unusedSeats: number;
  unusedSeatWaste: number;
  utilizationRate: number;
  optimizationAlerts: number;
  overdueRenewals: number;
  renewalsIn30Days: number;
  renewalsIn60Days: number;
  renewalsIn90Days: number;
}

export interface BillingDataQuality {
  missingCostCount: number;
  missingSeatCount: number;
  missingRenewalCount: number;
  conflictRenewalCount: number;
  completeToolCount: number;
  totalToolCount: number;
}

export interface BillingToolValidationInput {
  name: string;
  monthlyCost: number;
  totalSeats: number;
  usedSeats: number;
  costAllocationPercent: number;
}

export interface CategorySpend {
  category: string;
  spend: number;
  seats: number;
}

export interface TeamSpend {
  team: string;
  spend: number;
  seats: number;
  toolCount: number;
}

export interface TeamSpendTool {
  toolId: string;
  toolName: string;
  spend: number;
  seats: number;
  allocationPercent: number;
  dataSource: BillingTool["dataSource"];
}

export interface TeamSpendDrilldown extends TeamSpend {
  isUnallocated: boolean;
  tools: TeamSpendTool[];
}

export type SeatWasteRecommendationType = "reclaim_seats" | "add_seat_data" | "add_cost_data";

export interface SeatWasteRecommendation {
  toolId: string;
  toolName: string;
  type: SeatWasteRecommendationType;
  priority: "high" | "medium" | "low";
  message: string;
  unusedSeats: number;
  estimatedMonthlyWaste: number;
  utilizationRate: number;
  dataSource: BillingTool["dataSource"];
}

export function toNumber(value: number | string | null | undefined) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

export function validateBillingToolInput(input: BillingToolValidationInput) {
  if (!input.name.trim()) {
    return "Nom de l'outil requis";
  }

  if (input.monthlyCost < 0) {
    return "Le cout mensuel ne peut pas etre negatif";
  }

  if (input.totalSeats < 0 || input.usedSeats < 0) {
    return "Les licences ne peuvent pas etre negatives";
  }

  if (input.usedSeats > input.totalSeats) {
    return "Les licences utilisees ne peuvent pas depasser les licences achetees";
  }

  if (input.costAllocationPercent < 0 || input.costAllocationPercent > 100) {
    return "L'allocation doit etre comprise entre 0 et 100%";
  }

  return null;
}

function startOfDay(date: Date) {
  const normalized = new Date(date);
  normalized.setHours(0, 0, 0, 0);
  return normalized;
}

export function getDaysUntilRenewal(renewalDate: string | null, today = new Date()) {
  if (!renewalDate) {
    return null;
  }

  const renewal = new Date(`${renewalDate}T00:00:00`);
  if (Number.isNaN(renewal.getTime())) {
    return null;
  }

  const diffMs = renewal.getTime() - startOfDay(today).getTime();
  return Math.ceil(diffMs / 86_400_000);
}

export function getRenewalWindow(daysUntilRenewal: number | null): RenewalWindow {
  if (daysUntilRenewal === null) {
    return null;
  }

  if (daysUntilRenewal < 0) {
    return "overdue";
  }

  if (daysUntilRenewal <= 30) {
    return "30";
  }

  if (daysUntilRenewal <= 60) {
    return "60";
  }

  if (daysUntilRenewal <= 90) {
    return "90";
  }

  return "later";
}

export function getRenewalDateSource(
  manualRenewalDate: string | null,
  contractEndDate: string | null,
): RenewalDateSource {
  if (manualRenewalDate && contractEndDate && manualRenewalDate !== contractEndDate) {
    return "conflict";
  }

  if (manualRenewalDate) {
    return "manual";
  }

  if (contractEndDate) {
    return "contract";
  }

  return "missing";
}

export function mapBillingTool(row: BillingToolRow, today = new Date()): BillingTool {
  const monthlyCost = toNumber(row.monthly_cost);
  const totalSeats = Math.max(0, Math.trunc(toNumber(row.total_seats)));
  const usedSeats = Math.max(0, Math.trunc(toNumber(row.used_seats)));
  const unusedSeats = Math.max(0, totalSeats - usedSeats);
  const utilizationRate = totalSeats > 0 ? Math.round((usedSeats / totalSeats) * 100) : 0;
  const costPerSeat = totalSeats > 0 ? monthlyCost / totalSeats : null;
  const unusedSeatCost = costPerSeat === null ? 0 : costPerSeat * unusedSeats;
  const costAllocationPercent = Math.min(100, Math.max(0, toNumber(row.cost_allocation_percent ?? 100)));
  const manualRenewalDate = row.renewal_date ?? null;
  const contractEndDate = row.contracts?.end_date ?? null;
  const renewalDateSource = getRenewalDateSource(manualRenewalDate, contractEndDate);
  const effectiveRenewalDate = manualRenewalDate ?? contractEndDate;
  const daysUntilRenewal = getDaysUntilRenewal(effectiveRenewalDate, today);

  return {
    id: row.id,
    name: row.name,
    category: row.category,
    currency: row.currency || "EUR",
    monthlyCost,
    annualCost: monthlyCost * 12,
    totalSeats,
    usedSeats,
    unusedSeats,
    utilizationRate,
    costPerSeat,
    unusedSeatCost,
    costAllocationPercent,
    allocatedMonthlyCost: monthlyCost * (costAllocationPercent / 100),
    renewalDate: effectiveRenewalDate,
    manualRenewalDate,
    contractEndDate,
    renewalDateSource,
    hasRenewalDateConflict: renewalDateSource === "conflict",
    linkedContractId: row.linked_contract_id,
    linkedContractLabel: row.contracts?.contract_label ?? null,
    contractNoticeDeadline: row.contracts?.notice_deadline ?? null,
    daysUntilRenewal,
    renewalWindow: getRenewalWindow(daysUntilRenewal),
    ownerEmail: row.owner_email,
    teamId: row.team_id,
    teamName: row.teams?.name ?? null,
    dataSource: row.billing_source === "api" || row.billing_source === "contract" || row.billing_source === "invoice"
      ? row.billing_source
      : "manual",
  };
}

export function summarizeBillingTools(tools: BillingTool[]): BillingSummary {
  const monthlySpend = tools.reduce((total, tool) => total + tool.monthlyCost, 0);
  const annualSpend = tools.reduce((total, tool) => total + tool.annualCost, 0);
  const totalSeats = tools.reduce((total, tool) => total + tool.totalSeats, 0);
  const usedSeats = tools.reduce((total, tool) => total + tool.usedSeats, 0);
  const unusedSeats = Math.max(0, totalSeats - usedSeats);
  const unusedSeatWaste = tools.reduce((total, tool) => total + tool.unusedSeatCost, 0);
  const utilizationRate = totalSeats > 0 ? Math.round((usedSeats / totalSeats) * 100) : 0;
  const optimizationAlerts = tools.filter((tool) => tool.totalSeats > 0 && tool.unusedSeats > 0).length;
  const overdueRenewals = tools.filter((tool) => tool.renewalWindow === "overdue").length;
  const renewalsIn30Days = tools.filter((tool) => tool.renewalWindow === "30").length;
  const renewalsIn60Days = tools.filter((tool) => tool.renewalWindow === "30" || tool.renewalWindow === "60").length;
  const renewalsIn90Days = tools.filter((tool) => (
    tool.renewalWindow === "30"
    || tool.renewalWindow === "60"
    || tool.renewalWindow === "90"
  )).length;

  return {
    monthlySpend,
    annualSpend,
    totalSeats,
    usedSeats,
    unusedSeats,
    unusedSeatWaste,
    utilizationRate,
    optimizationAlerts,
    overdueRenewals,
    renewalsIn30Days,
    renewalsIn60Days,
    renewalsIn90Days,
  };
}

export function summarizeBillingDataQuality(tools: BillingTool[]): BillingDataQuality {
  return tools.reduce(
    (summary, tool) => {
      const missingCost = tool.monthlyCost <= 0;
      const missingSeats = tool.totalSeats <= 0;
      const missingRenewal = tool.renewalDateSource === "missing";
      const renewalConflict = tool.renewalDateSource === "conflict";

      summary.totalToolCount += 1;
      if (missingCost) summary.missingCostCount += 1;
      if (missingSeats) summary.missingSeatCount += 1;
      if (missingRenewal) summary.missingRenewalCount += 1;
      if (renewalConflict) summary.conflictRenewalCount += 1;
      if (!missingCost && !missingSeats && !missingRenewal && !renewalConflict) {
        summary.completeToolCount += 1;
      }

      return summary;
    },
    {
      missingCostCount: 0,
      missingSeatCount: 0,
      missingRenewalCount: 0,
      conflictRenewalCount: 0,
      completeToolCount: 0,
      totalToolCount: 0,
    },
  );
}

export function summarizeCategorySpend(tools: BillingTool[]): CategorySpend[] {
  const categoryMap = new Map<string, CategorySpend>();

  tools.forEach((tool) => {
    const current = categoryMap.get(tool.category) ?? { category: tool.category, spend: 0, seats: 0 };
    current.spend += tool.monthlyCost;
    current.seats += tool.totalSeats;
    categoryMap.set(tool.category, current);
  });

  return [...categoryMap.values()].sort((a, b) => b.spend - a.spend);
}

export function summarizeTeamSpend(tools: BillingTool[]): TeamSpend[] {
  return summarizeTeamSpendDrilldown(tools)
    .map(({ team, spend, seats, toolCount }) => ({ team, spend, seats, toolCount }));
}

export function summarizeTeamSpendDrilldown(tools: BillingTool[]): TeamSpendDrilldown[] {
  const teamMap = new Map<string, TeamSpendDrilldown>();

  tools.forEach((tool) => {
    const teamName = tool.teamName ?? "Non alloue";
    const current = teamMap.get(teamName) ?? {
      team: teamName,
      spend: 0,
      seats: 0,
      toolCount: 0,
      isUnallocated: !tool.teamName,
      tools: [],
    };
    const seats = Math.round(tool.totalSeats * (tool.costAllocationPercent / 100));
    const spend = tool.allocatedMonthlyCost;

    current.spend += tool.allocatedMonthlyCost;
    current.seats += seats;
    current.toolCount += 1;
    current.isUnallocated = current.isUnallocated || !tool.teamName;
    current.tools.push({
      toolId: tool.id,
      toolName: tool.name,
      spend,
      seats,
      allocationPercent: tool.costAllocationPercent,
      dataSource: tool.dataSource,
    });
    teamMap.set(teamName, current);
  });

  return [...teamMap.values()]
    .map((team) => ({
      ...team,
      tools: team.tools.sort((a, b) => b.spend - a.spend),
    }))
    .sort((a, b) => b.spend - a.spend);
}

export function getSeatWasteRecommendations(tools: BillingTool[]): SeatWasteRecommendation[] {
  return tools
    .flatMap((tool): SeatWasteRecommendation[] => {
      if (tool.totalSeats === 0) {
        return [{
          toolId: tool.id,
          toolName: tool.name,
          type: "add_seat_data",
          priority: tool.monthlyCost > 0 ? "medium" : "low",
          message: "Add purchased and assigned seats to calculate waste.",
          unusedSeats: 0,
          estimatedMonthlyWaste: 0,
          utilizationRate: 0,
          dataSource: tool.dataSource,
        }];
      }

      if (tool.monthlyCost === 0) {
        return [{
          toolId: tool.id,
          toolName: tool.name,
          type: "add_cost_data",
          priority: tool.unusedSeats > 0 ? "medium" : "low",
          message: "Add monthly cost to estimate unused-seat waste.",
          unusedSeats: tool.unusedSeats,
          estimatedMonthlyWaste: 0,
          utilizationRate: tool.utilizationRate,
          dataSource: tool.dataSource,
        }];
      }

      if (tool.unusedSeats === 0) {
        return [];
      }

      const priority = tool.unusedSeatCost >= 500 || tool.unusedSeats >= 10
        ? "high"
        : tool.unusedSeatCost >= 100 || tool.unusedSeats >= 3
          ? "medium"
          : "low";

      return [{
        toolId: tool.id,
        toolName: tool.name,
        type: "reclaim_seats",
        priority,
        message: `Review ${tool.unusedSeats} unused seat${tool.unusedSeats > 1 ? "s" : ""} before renewal.`,
        unusedSeats: tool.unusedSeats,
        estimatedMonthlyWaste: tool.unusedSeatCost,
        utilizationRate: tool.utilizationRate,
        dataSource: tool.dataSource,
      }];
    })
    .sort((a, b) => {
      const priorityWeight = { high: 0, medium: 1, low: 2 };
      const priorityDiff = priorityWeight[a.priority] - priorityWeight[b.priority];
      if (priorityDiff !== 0) {
        return priorityDiff;
      }

      return b.estimatedMonthlyWaste - a.estimatedMonthlyWaste;
    });
}
