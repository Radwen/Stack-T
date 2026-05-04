import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = process.cwd();
const tempDir = await mkdtemp(path.join(tmpdir(), "stack-t-billing-"));
const bundlePath = path.join(tempDir, "billingCalculations.mjs");

try {
  await build({
    entryPoints: [path.join(root, "src/lib/billingCalculations.ts")],
    outfile: bundlePath,
    bundle: true,
    format: "esm",
    platform: "node",
    logLevel: "silent",
  });

  const {
    getDaysUntilRenewal,
    getRenewalDateSource,
    getRenewalWindow,
    getSeatWasteRecommendations,
    mapBillingTool,
    summarizeBillingDataQuality,
    summarizeBillingTools,
    summarizeCategorySpend,
    summarizeTeamSpend,
    summarizeTeamSpendDrilldown,
    toNumber,
    validateBillingToolInput,
  } = await import(pathToFileURL(bundlePath));

  assert.equal(toNumber("42.5"), 42.5);
  assert.equal(toNumber("not-a-number"), 0);
  assert.equal(validateBillingToolInput({
    name: "",
    monthlyCost: 10,
    totalSeats: 10,
    usedSeats: 9,
    costAllocationPercent: 100,
  }), "Nom de l'outil requis");
  assert.equal(validateBillingToolInput({
    name: "HubSpot",
    monthlyCost: -1,
    totalSeats: 10,
    usedSeats: 9,
    costAllocationPercent: 100,
  }), "Le cout mensuel ne peut pas etre negatif");
  assert.equal(validateBillingToolInput({
    name: "HubSpot",
    monthlyCost: 10,
    totalSeats: 5,
    usedSeats: 9,
    costAllocationPercent: 100,
  }), "Les licences utilisees ne peuvent pas depasser les licences achetees");
  assert.equal(validateBillingToolInput({
    name: "HubSpot",
    monthlyCost: 10,
    totalSeats: 10,
    usedSeats: 9,
    costAllocationPercent: 101,
  }), "L'allocation doit etre comprise entre 0 et 100%");
  assert.equal(validateBillingToolInput({
    name: "HubSpot",
    monthlyCost: 10,
    totalSeats: 10,
    usedSeats: 9,
    costAllocationPercent: 100,
  }), null);
  assert.equal(getDaysUntilRenewal("2026-05-14", new Date("2026-05-04T12:00:00")), 10);
  assert.equal(getRenewalWindow(-1), "overdue");
  assert.equal(getRenewalWindow(30), "30");
  assert.equal(getRenewalWindow(61), "90");
  assert.equal(getRenewalWindow(91), "later");
  assert.equal(getRenewalDateSource("2026-05-14", null), "manual");
  assert.equal(getRenewalDateSource(null, "2026-05-14"), "contract");
  assert.equal(getRenewalDateSource(null, null), "missing");
  assert.equal(getRenewalDateSource("2026-05-14", "2026-06-14"), "conflict");

  const tools = [
    mapBillingTool({
      id: "hubspot",
      name: "HubSpot",
      category: "CRM",
      monthly_cost: 1200,
      total_seats: 10,
      used_seats: 7,
      currency: "EUR",
      billing_source: "contract",
      cost_allocation_percent: 50,
      renewal_date: "2026-05-20",
      owner_email: "revops@example.com",
      team_id: "sales",
      linked_contract_id: "contract-1",
      teams: { name: "Sales" },
      contracts: {
        contract_label: "HubSpot 2026",
        notice_deadline: "2026-04-20",
        end_date: "2026-05-20",
      },
    }, new Date("2026-05-04T12:00:00")),
    mapBillingTool({
      id: "slack",
      name: "Slack",
      category: "Collaboration",
      monthly_cost: 500,
      total_seats: 25,
      used_seats: 25,
      currency: null,
      billing_source: "unknown",
      cost_allocation_percent: 100,
      renewal_date: "2026-07-15",
      owner_email: null,
      team_id: null,
      linked_contract_id: null,
      teams: null,
      contracts: null,
    }, new Date("2026-05-04T12:00:00")),
  ];

  assert.equal(tools[0].unusedSeats, 3);
  assert.equal(tools[0].costPerSeat, 120);
  assert.equal(tools[0].unusedSeatCost, 360);
  assert.equal(tools[0].allocatedMonthlyCost, 600);
  assert.equal(tools[0].renewalWindow, "30");
  assert.equal(tools[0].renewalDateSource, "manual");
  assert.equal(tools[0].hasRenewalDateConflict, false);
  assert.equal(tools[1].currency, "EUR");
  assert.equal(tools[1].dataSource, "manual");

  const renewalConflictTool = mapBillingTool({
    id: "salesforce",
    name: "Salesforce",
    category: "CRM",
    monthly_cost: 1500,
    total_seats: 20,
    used_seats: 18,
    currency: "EUR",
    billing_source: "contract",
    cost_allocation_percent: 100,
    renewal_date: "2026-06-01",
    owner_email: "finance@example.com",
    team_id: null,
    linked_contract_id: "contract-2",
    teams: null,
    contracts: {
      contract_label: "Salesforce 2026",
      notice_deadline: "2026-05-01",
      end_date: "2026-07-01",
    },
  }, new Date("2026-05-04T12:00:00"));

  assert.equal(renewalConflictTool.renewalDate, "2026-06-01");
  assert.equal(renewalConflictTool.contractEndDate, "2026-07-01");
  assert.equal(renewalConflictTool.contractNoticeDeadline, "2026-05-01");
  assert.equal(renewalConflictTool.renewalDateSource, "conflict");
  assert.equal(renewalConflictTool.hasRenewalDateConflict, true);

  assert.deepEqual(summarizeBillingTools(tools), {
    monthlySpend: 1700,
    annualSpend: 20400,
    totalSeats: 35,
    usedSeats: 32,
    unusedSeats: 3,
    unusedSeatWaste: 360,
    utilizationRate: 91,
    optimizationAlerts: 1,
    overdueRenewals: 0,
    renewalsIn30Days: 1,
    renewalsIn60Days: 1,
    renewalsIn90Days: 2,
  });

  assert.deepEqual(summarizeBillingDataQuality(tools), {
    missingCostCount: 0,
    missingSeatCount: 0,
    missingRenewalCount: 0,
    conflictRenewalCount: 0,
    completeToolCount: 2,
    totalToolCount: 2,
  });

  assert.deepEqual(summarizeBillingDataQuality([
    tools[0],
    renewalConflictTool,
    mapBillingTool({
      id: "apollo",
      name: "Apollo",
      category: "Sales",
      monthly_cost: 0,
      total_seats: null,
      used_seats: null,
      currency: "EUR",
      billing_source: "manual",
      cost_allocation_percent: 100,
      renewal_date: null,
      owner_email: null,
      team_id: null,
      linked_contract_id: null,
      teams: null,
      contracts: null,
    }, new Date("2026-05-04T12:00:00")),
  ]), {
    missingCostCount: 1,
    missingSeatCount: 1,
    missingRenewalCount: 1,
    conflictRenewalCount: 1,
    completeToolCount: 1,
    totalToolCount: 3,
  });

  assert.deepEqual(summarizeCategorySpend(tools).map(({ category, spend, seats }) => ({ category, spend, seats })), [
    { category: "CRM", spend: 1200, seats: 10 },
    { category: "Collaboration", spend: 500, seats: 25 },
  ]);

  assert.deepEqual(summarizeTeamSpend(tools), [
    { team: "Sales", spend: 600, seats: 5, toolCount: 1 },
    { team: "Non alloue", spend: 500, seats: 25, toolCount: 1 },
  ]);

  assert.deepEqual(summarizeTeamSpendDrilldown(tools), [
    {
      team: "Sales",
      spend: 600,
      seats: 5,
      toolCount: 1,
      isUnallocated: false,
      tools: [{
        toolId: "hubspot",
        toolName: "HubSpot",
        spend: 600,
        seats: 5,
        allocationPercent: 50,
        dataSource: "contract",
      }],
    },
    {
      team: "Non alloue",
      spend: 500,
      seats: 25,
      toolCount: 1,
      isUnallocated: true,
      tools: [{
        toolId: "slack",
        toolName: "Slack",
        spend: 500,
        seats: 25,
        allocationPercent: 100,
        dataSource: "manual",
      }],
    },
  ]);

  assert.deepEqual(getSeatWasteRecommendations(tools), [
    {
      toolId: "hubspot",
      toolName: "HubSpot",
      type: "reclaim_seats",
      priority: "medium",
      message: "Review 3 unused seats before renewal.",
      unusedSeats: 3,
      estimatedMonthlyWaste: 360,
      utilizationRate: 70,
      dataSource: "contract",
    },
  ]);

  assert.deepEqual(getSeatWasteRecommendations([
    mapBillingTool({
      id: "apollo",
      name: "Apollo",
      category: "Sales",
      monthly_cost: 300,
      total_seats: null,
      used_seats: null,
      currency: "EUR",
      billing_source: "manual",
      cost_allocation_percent: 100,
      renewal_date: null,
      owner_email: null,
      team_id: null,
      linked_contract_id: null,
      teams: null,
      contracts: null,
    }, new Date("2026-05-04T12:00:00")),
    mapBillingTool({
      id: "zendesk",
      name: "Zendesk",
      category: "Support",
      monthly_cost: 0,
      total_seats: 10,
      used_seats: 7,
      currency: "EUR",
      billing_source: "manual",
      cost_allocation_percent: 100,
      renewal_date: null,
      owner_email: null,
      team_id: null,
      linked_contract_id: null,
      teams: null,
      contracts: null,
    }, new Date("2026-05-04T12:00:00")),
  ]).map(({ toolId, type, priority }) => ({ toolId, type, priority })), [
    { toolId: "apollo", type: "add_seat_data", priority: "medium" },
    { toolId: "zendesk", type: "add_cost_data", priority: "medium" },
  ]);

  console.log("Billing calculation verification passed.");
} finally {
  await rm(tempDir, { recursive: true, force: true });
}
