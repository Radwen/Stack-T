import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = process.cwd();
const tempDir = await mkdtemp(path.join(tmpdir(), "stack-t-integrations-"));
const bundlePath = path.join(tempDir, "integrationTruth.mjs");

const expectedWorkflowActions = new Set([
  "google:create_user",
  "google:delete_user",
  "google:suspend_user",
  "microsoft:create_user",
  "microsoft:delete_user",
  "microsoft:block_signin",
  "onoff:delete_member",
  "onoff:list_numbers",
]);

const plannedCandidateIds = new Set([
  "zendesk",
  "apollo",
  "cognism",
  "outreach",
  "salesloft",
]);

function edgeFunctionExists(name) {
  return existsSync(path.join(root, "supabase/functions", name, "index.ts"));
}

try {
  await build({
    stdin: {
      contents: `
        export {
          INTEGRATION_CATALOG,
          getCapabilityStatus,
          getCatalogSummary,
        } from "./src/config/integrationCatalog.ts";
        export {
          canonicalActionId,
          listActiveWorkflowActions,
        } from "./src/config/workflowActions.ts";
      `,
      resolveDir: root,
      sourcefile: "integration-truth-entry.ts",
      loader: "ts",
    },
    outfile: bundlePath,
    bundle: true,
    format: "esm",
    platform: "node",
    logLevel: "silent",
    external: ["@/types/workflow"],
  });

  const {
    INTEGRATION_CATALOG,
    canonicalActionId,
    getCatalogSummary,
    listActiveWorkflowActions,
  } = await import(pathToFileURL(bundlePath));

  const catalogIds = new Set();
  for (const integration of INTEGRATION_CATALOG) {
    assert.ok(!catalogIds.has(integration.id), `Duplicate integration id: ${integration.id}`);
    catalogIds.add(integration.id);

    for (const capability of integration.capabilities) {
      if (capability.status === "live") {
        const edgeFunction = integration.edgeFunctions?.[capability.id];
        assert.ok(edgeFunction, `${integration.id}:${capability.id} is live but has no edge function`);
        assert.ok(
          edgeFunctionExists(edgeFunction),
          `${integration.id}:${capability.id} references missing edge function ${edgeFunction}`,
        );
      }
    }
  }

  for (const integrationId of plannedCandidateIds) {
    const integration = INTEGRATION_CATALOG.find((candidate) => candidate.id === integrationId);
    assert.ok(integration, `${integrationId} catalog candidate missing`);
    assert.equal(
      integration.priority,
      "planned",
      `${integrationId} must stay planned until a design-partner-backed connector is implemented`,
    );
    assert.equal(
      integration.capabilities.some((capability) => capability.status === "live"),
      false,
      `${integrationId} must not expose live capabilities without implemented Edge Functions`,
    );
    assert.equal(
      Boolean(integration.edgeFunctions),
      false,
      `${integrationId} must not reference Edge Functions until the connector is implemented`,
    );
  }

  const catalogSummary = getCatalogSummary();
  const expectedSeatTrackingCount = INTEGRATION_CATALOG.filter((integration) => {
    return integration.capabilities.some((capability) => {
      return capability.id === "seatUsage" && capability.status !== "planned";
    });
  }).length;
  const expectedSpendTrackingCount = INTEGRATION_CATALOG.filter((integration) => {
    return integration.capabilities.some((capability) => {
      return capability.id === "billing" && capability.status !== "planned";
    });
  }).length;

  assert.equal(
    catalogSummary.seatTracking,
    expectedSeatTrackingCount,
    "Catalog summary must not count planned-only seat capabilities as tracking",
  );
  assert.equal(
    catalogSummary.spendTracking,
    expectedSpendTrackingCount,
    "Catalog summary must not count planned-only billing capabilities as tracking",
  );

  const slack = INTEGRATION_CATALOG.find((integration) => integration.id === "slack");
  assert.ok(slack, "Slack catalog item missing");
  assert.equal(slack.priority, "live", "Slack should be live for OAuth + user listing only");
  assert.equal(slack.connection, "oauth", "Slack must use OAuth for the live connector");
  assert.equal(
    slack.edgeFunctions?.listUsers,
    "list-slack-users",
    "Slack live listUsers must map to list-slack-users",
  );
  assert.equal(
    slack.capabilities.some((capability) => {
      return (capability.id === "createUser" || capability.id === "deleteUser") && capability.status === "live";
    }),
    false,
    "Slack write lifecycle capabilities must stay non-live until Admin API support is implemented and tested",
  );

  const hubspot = INTEGRATION_CATALOG.find((integration) => integration.id === "hubspot");
  assert.ok(hubspot, "HubSpot catalog item missing");
  assert.equal(
    hubspot.requiredScopes?.includes("settings.users.read"),
    true,
    "HubSpot list users must request settings.users.read",
  );
  assert.equal(
    hubspot.requiredScopes?.includes("crm.objects.users.read"),
    false,
    "HubSpot list users must not rely on CRM object user scope for Settings API",
  );
  assert.equal(
    hubspot.edgeFunctions?.listUsers,
    "list-hubspot-users",
    "HubSpot live listUsers must map to list-hubspot-users",
  );
  assert.equal(
    hubspot.capabilities.some((capability) => {
      return (capability.id === "createUser" || capability.id === "deleteUser") && capability.status === "live";
    }),
    false,
    "HubSpot write lifecycle capabilities must stay non-live until a tested write Edge Function exists",
  );

  const notion = INTEGRATION_CATALOG.find((integration) => integration.id === "notion");
  assert.ok(notion, "Notion catalog item missing");
  assert.equal(
    notion.edgeFunctions?.listUsers,
    "list-notion-users",
    "Notion live listUsers must map to list-notion-users",
  );
  assert.equal(
    notion.capabilities.some((capability) => {
      return (capability.id === "createUser" || capability.id === "deleteUser") && capability.status !== "planned";
    }),
    false,
    "Normal Notion OAuth connector must not claim create/delete lifecycle support",
  );

  const onoff = INTEGRATION_CATALOG.find((integration) => integration.id === "onoff");
  assert.ok(onoff, "OnOff catalog item missing");
  assert.equal(
    onoff.edgeFunctions?.deleteUser,
    "manage-onoff-member",
    "OnOff live offboarding must map deleteUser to manage-onoff-member",
  );
  assert.equal(
    onoff.capabilities.some((capability) => capability.id === "suspendUser" && capability.status === "live"),
    false,
    "OnOff must not claim live suspend support because the wired backend deletes members",
  );
  assert.equal(
    onoff.capabilities.some((capability) => capability.id === "deleteUser" && capability.status === "live"),
    true,
    "OnOff deleteUser should stay live while manage-onoff-member delete_member exists",
  );

  const activeActions = listActiveWorkflowActions();
  const activeActionIds = activeActions.map((action) => canonicalActionId(action.integration_id, action.action_key)).sort();
  assert.deepEqual(activeActionIds, [...expectedWorkflowActions].sort());

  for (const action of activeActions) {
    assert.ok(action.edge_function, `${action.integration_id}:${action.action_key} has no Edge Function`);
    assert.ok(
      edgeFunctionExists(action.edge_function),
      `${action.integration_id}:${action.action_key} references missing Edge Function ${action.edge_function}`,
    );

    if (action.edge_function === "manage-google-user" || action.edge_function === "manage-microsoft-user") {
      assert.ok(action.execution_action, `${action.integration_id}:${action.action_key} needs execution_action`);
      assert.ok(
        ["create", "delete", "suspend"].includes(action.execution_action),
        `${action.integration_id}:${action.action_key} has unsupported execution_action ${action.execution_action}`,
      );
    }
  }

  console.log("Integration truth verification passed.");
} finally {
  await rm(tempDir, { recursive: true, force: true });
}
