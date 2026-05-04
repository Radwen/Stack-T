import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();

async function read(relativePath) {
  return readFile(path.join(root, relativePath), "utf8");
}

function assertIncludes(source, expected, label) {
  assert.ok(source.includes(expected), `${label} missing: ${expected}`);
}

function assertMatches(source, pattern, label) {
  assert.ok(pattern.test(source), `${label} missing pattern: ${pattern}`);
}

function extractTableBlock(source, tableName) {
  const ifNotExistsStart = source.indexOf(`CREATE TABLE IF NOT EXISTS public.${tableName}`);
  const plainStart = source.indexOf(`CREATE TABLE public.${tableName}`);
  const start = ifNotExistsStart !== -1 ? ifNotExistsStart : plainStart;
  assert.notEqual(start, -1, `Missing table ${tableName}`);

  const end = source.indexOf("\n);", start);
  assert.notEqual(end, -1, `Could not find end of table ${tableName}`);
  return source.slice(start, end + 3);
}

function extractCheckValues(source, tableName, columnName, label) {
  const tableBlock = extractTableBlock(source, tableName);
  const pattern = new RegExp(`${columnName}\\s+TEXT[^;]*?CHECK\\s*\\([^;]*?${columnName}\\s+IN\\s*\\(([^)]*)\\)`, "s");
  const match = tableBlock.match(pattern);
  assert.ok(match, `${label} missing ${columnName} CHECK IN constraint`);

  return [...match[1].matchAll(/'([^']+)'/g)].map((valueMatch) => valueMatch[1]);
}

function assertSameValues(actual, expected, label) {
  assert.deepEqual([...actual].sort(), [...expected].sort(), `${label} values are out of sync`);
}

function extractInlineCheckValues(source, columnName, label) {
  const pattern = new RegExp(`${columnName}\\s+[^,;]*?CHECK\\s*\\([^;]*?${columnName}\\s+IN\\s*\\(([^)]*)\\)`, "s");
  const match = source.match(pattern);
  assert.ok(match, `${label} missing ${columnName} CHECK IN constraint`);

  return [...match[1].matchAll(/'([^']+)'/g)].map((valueMatch) => valueMatch[1]);
}

const lifecycleRunStatuses = ["prepared", "running", "completed", "failed", "blocked", "cancelled"];
const lifecycleToolStatuses = ["prepared", "manual_required", "running", "succeeded", "failed", "blocked", "skipped"];
const lifecycleCapabilityStatuses = ["live", "partial", "planned", "unavailable"];
const lifecycleEventStatuses = ["info", "success", "warning", "error"];
const lifecycleEventTypes = [
  "request_prepared",
  "tool_prepared",
  "status_changed",
  "manual_required",
  "execution_succeeded",
  "execution_failed",
  "execution_blocked",
  "access_request_approved",
  "manual_follow_up_created",
];
const accessRequestStatuses = ["pending", "approved", "rejected"];
const billingSources = ["manual", "api", "contract", "invoice"];

const [
  initialSchemaMigration,
  lifecycleMigration,
  billingMigration,
  requestsMigration,
  decisionNotesMigration,
  requestReviewerMigration,
  integrationCredentialsMigration,
  oauthCredentialMigration,
  integrationRequestsMigration,
  types,
  supabaseClient,
  lifecycleHook,
  accessHook,
  integrationRequestsHook,
  billingHook,
  userProfileHook,
  dashboardPage,
  toolCard,
  onoffHook,
  slackHook,
  hubspotHook,
  notionHook,
  integrationCredentialsHelper,
  workflowHook,
  listSlackUsersFunction,
  listHubSpotUsersFunction,
  listNotionUsersFunction,
  manageIntegrationCredentialFunction,
  listOnOffMembersFunction,
  manageOnOffMemberFunction,
  requestsPage,
  accessRequestModal,
  requestToolModal,
  addIntegrationModal,
  integrationsPage,
] = await Promise.all([
  read("supabase/migrations/20260109164238_initial_schema.sql"),
  read("supabase/migrations/20260429174107_create_lifecycle_requests.sql"),
  read("supabase/migrations/20260504120000_add_manual_billing_fields_to_tools.sql"),
  read("supabase/migrations/20260504123000_support_access_request_tool_snapshots.sql"),
  read("supabase/migrations/20260504133000_add_access_request_decision_notes.sql"),
  read("supabase/migrations/20260504134500_add_access_request_reviewer.sql"),
  read("supabase/migrations/20260504115324_add_integration_credentials.sql"),
  read("supabase/migrations/20260504131125_move_oauth_tokens_to_integration_credentials.sql"),
  read("supabase/migrations/20260504121043_create_integration_requests.sql"),
  read("src/integrations/supabase/types.ts"),
  read("src/integrations/supabase/client.ts"),
  read("src/hooks/useLifecycleRequests.ts"),
  read("src/hooks/useAccessRequests.ts"),
  read("src/hooks/useIntegrationRequests.ts"),
  read("src/hooks/useBillingOverview.ts"),
  read("src/hooks/useUserProfile.ts"),
  read("src/pages/Dashboard.tsx"),
  read("src/components/tools/ToolCard.tsx"),
  read("src/hooks/useOnOffAuth.ts"),
  read("src/hooks/useSlackAuth.ts"),
  read("src/hooks/useHubSpotAuth.ts"),
  read("src/hooks/useNotionAuth.ts"),
  read("src/lib/integrationCredentials.ts"),
  read("src/hooks/useWorkflows.ts"),
  read("supabase/functions/list-slack-users/index.ts"),
  read("supabase/functions/list-hubspot-users/index.ts"),
  read("supabase/functions/list-notion-users/index.ts"),
  read("supabase/functions/manage-integration-credential/index.ts"),
  read("supabase/functions/list-onoff-members/index.ts"),
  read("supabase/functions/manage-onoff-member/index.ts"),
  read("src/pages/Requests.tsx"),
  read("src/components/modals/AccessRequestModal.tsx"),
  read("src/components/modals/RequestToolModal.tsx"),
  read("src/components/modals/AddIntegrationModal.tsx"),
  read("src/pages/Integrations.tsx"),
]);

[
  "CREATE TABLE IF NOT EXISTS public.lifecycle_requests",
  "CREATE TABLE IF NOT EXISTS public.lifecycle_request_tools",
  "CREATE TABLE IF NOT EXISTS public.lifecycle_events",
  "ALTER TABLE public.lifecycle_requests ENABLE ROW LEVEL SECURITY",
  "ALTER TABLE public.lifecycle_request_tools ENABLE ROW LEVEL SECURITY",
  "ALTER TABLE public.lifecycle_events ENABLE ROW LEVEL SECURITY",
  "CREATE POLICY \"Lifecycle requests are visible to owners and operators\"",
  "CREATE POLICY \"Lifecycle tools are editable by request owners and operators\"",
  "CREATE POLICY \"Lifecycle events can be appended by request owners and operators\"",
].forEach((expected) => assertIncludes(lifecycleMigration, expected, "lifecycle migration"));

assertSameValues(
  extractCheckValues(lifecycleMigration, "lifecycle_requests", "status", "lifecycle_requests"),
  lifecycleRunStatuses,
  "lifecycle request status constraint",
);
assertSameValues(
  extractCheckValues(lifecycleMigration, "lifecycle_request_tools", "execution_status", "lifecycle_request_tools"),
  lifecycleToolStatuses,
  "lifecycle tool execution_status constraint",
);
assertSameValues(
  extractCheckValues(lifecycleMigration, "lifecycle_request_tools", "capability_status", "lifecycle_request_tools"),
  lifecycleCapabilityStatuses,
  "lifecycle tool capability_status constraint",
);
assertSameValues(
  extractCheckValues(lifecycleMigration, "lifecycle_events", "event_type", "lifecycle_events"),
  lifecycleEventTypes,
  "lifecycle event_type constraint",
);
assertSameValues(
  extractCheckValues(lifecycleMigration, "lifecycle_events", "status", "lifecycle_events"),
  lifecycleEventStatuses,
  "lifecycle event status constraint",
);

[
  `export type LifecycleRunStatus = "${lifecycleRunStatuses.join("\" | \"")}"`,
  `export type LifecycleExecutionStatus =`,
].forEach((expected) => assertIncludes(lifecycleHook, expected, "lifecycle hook type contract"));

for (const status of lifecycleToolStatuses) {
  assertIncludes(lifecycleHook, `"${status}"`, "lifecycle hook execution status usage");
}

for (const status of lifecycleCapabilityStatuses) {
  assert.ok(
    lifecycleHook.includes(`"${status}"`) || accessHook.includes(`"${status}"`),
    `No app code writes lifecycle capability status ${status}`,
  );
}

for (const eventType of lifecycleEventTypes) {
  assert.ok(
    lifecycleHook.includes(`"${eventType}"`) || accessHook.includes(`"${eventType}"`),
    `No app code writes lifecycle event type ${eventType}`,
  );
}

assertSameValues(
  extractCheckValues(initialSchemaMigration, "access_requests", "status", "access_requests"),
  accessRequestStatuses,
  "access request status constraint",
);
for (const status of accessRequestStatuses) {
  assert.ok(
    accessHook.includes(`"${status}"`) || accessRequestModal.includes(`status: "${status}"`) || requestToolModal.includes(`status: "${status}"`),
    `No app code writes access request status ${status}`,
  );
}

assertSameValues(
  extractInlineCheckValues(billingMigration, "billing_source", "tools billing migration"),
  billingSources,
  "tools billing_source constraint",
);
for (const source of billingSources) {
  assertIncludes(billingMigration, `'${source}'`, "billing source migration value");
}
assertMatches(
  billingMigration,
  /cost_allocation_percent\s+>=\s+0[\s\S]*cost_allocation_percent\s+<=\s+100/,
  "billing allocation percent bounds",
);

[
  "ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'EUR'",
  "ADD COLUMN IF NOT EXISTS billing_source TEXT NOT NULL DEFAULT 'manual'",
  "ADD COLUMN IF NOT EXISTS renewal_date DATE",
  "ADD COLUMN IF NOT EXISTS owner_email TEXT",
  "ADD COLUMN IF NOT EXISTS team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL",
  "ADD COLUMN IF NOT EXISTS linked_contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL",
  "ADD COLUMN IF NOT EXISTS cost_allocation_percent DECIMAL(5,2) NOT NULL DEFAULT 100",
  "CREATE INDEX IF NOT EXISTS idx_tools_team_id",
  "CREATE INDEX IF NOT EXISTS idx_tools_renewal_date",
  "CREATE INDEX IF NOT EXISTS idx_tools_linked_contract_id",
].forEach((expected) => assertIncludes(billingMigration, expected, "billing migration"));

[
  "ADD COLUMN IF NOT EXISTS tool_name TEXT",
  "ADD COLUMN IF NOT EXISTS tool_category TEXT",
  "ADD COLUMN IF NOT EXISTS lifecycle_request_id UUID REFERENCES public.lifecycle_requests(id) ON DELETE SET NULL",
  "ALTER COLUMN tool_id DROP NOT NULL",
  "ON DELETE SET NULL",
  "CREATE INDEX IF NOT EXISTS idx_access_requests_lifecycle_request_id",
].forEach((expected) => assertIncludes(requestsMigration, expected, "requests migration"));

[
  "ALTER TABLE public.access_requests",
  "ADD COLUMN IF NOT EXISTS decision_note TEXT",
].forEach((expected) => assertIncludes(decisionNotesMigration, expected, "access request decision notes migration"));

[
  "ALTER TABLE public.access_requests",
  "ADD COLUMN IF NOT EXISTS reviewer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL",
  "CREATE INDEX IF NOT EXISTS idx_access_requests_reviewer_id",
].forEach((expected) => assertIncludes(requestReviewerMigration, expected, "access request reviewer migration"));

[
  "CREATE TABLE IF NOT EXISTS public.integration_credentials",
  "user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE",
  "integration_id text NOT NULL",
  "credential_type text NOT NULL DEFAULT 'api_key'",
  "secret_value text NOT NULL",
  "UNIQUE (user_id, integration_id, credential_type)",
  "ALTER TABLE public.integration_credentials ENABLE ROW LEVEL SECURITY",
  "UPDATE public.profiles",
  "SET onoff_api_key = NULL",
].forEach((expected) => assertIncludes(integrationCredentialsMigration, expected, "integration credentials migration"));

assert.equal(
  /CREATE POLICY[\s\S]+integration_credentials/.test(integrationCredentialsMigration),
  false,
  "integration_credentials should not add client-readable RLS policies",
);

[
  "INSERT INTO public.integration_credentials",
  "integration_id",
  "credential_type",
  "secret_value",
  "'slack'",
  "'hubspot'",
  "'notion'",
  "'oauth_token'",
  "slack_token",
  "hubspot_token",
  "notion_token",
  "ON CONFLICT (user_id, integration_id, credential_type)",
  "DO UPDATE SET",
  "UPDATE public.profiles",
  "slack_token = NULL",
  "hubspot_token = NULL",
  "notion_token = NULL",
].forEach((expected) => assertIncludes(oauthCredentialMigration, expected, "OAuth credential migration"));

[
  "CREATE TABLE IF NOT EXISTS public.integration_requests",
  "user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE",
  "integration_id TEXT NOT NULL",
  "integration_name TEXT NOT NULL",
  "requested_capabilities TEXT[] NOT NULL DEFAULT '{}'",
  "UNIQUE (user_id, integration_id)",
  "ALTER TABLE public.integration_requests ENABLE ROW LEVEL SECURITY",
  "CREATE POLICY \"Users can view their own integration requests\"",
  "CREATE POLICY \"Users can create their own integration requests\"",
  "CREATE POLICY \"Users can update their own integration requests\"",
  "TO authenticated",
  "(select auth.uid()) IS NOT NULL AND (select auth.uid()) = user_id",
  "EXECUTE FUNCTION public.update_updated_at_column()",
].forEach((expected) => assertIncludes(integrationRequestsMigration, expected, "integration requests migration"));

assertSameValues(
  extractCheckValues(integrationRequestsMigration, "integration_requests", "status", "integration_requests"),
  ["requested", "reviewing", "planned", "declined", "shipped"],
  "integration request status constraint",
);
assertSameValues(
  extractCheckValues(integrationRequestsMigration, "integration_requests", "priority", "integration_requests"),
  ["live", "next", "planned"],
  "integration request priority constraint",
);
assertSameValues(
  extractCheckValues(integrationRequestsMigration, "integration_requests", "connection", "integration_requests"),
  ["oauth", "api_key", "planned"],
  "integration request connection constraint",
);

[
  "lifecycle_requests:",
  "lifecycle_request_tools:",
  "lifecycle_events:",
  "integration_credentials:",
  "integration_requests:",
  "lifecycle_request_id: string | null",
  "decision_note: string | null",
  "reviewer_id: string | null",
  "tool_name: string | null",
  "tool_category: string | null",
  "currency: string",
  "billing_source: string",
  "renewal_date: string | null",
  "owner_email: string | null",
  "linked_contract_id: string | null",
  "cost_allocation_percent: number",
  "requested_capabilities: string[]",
  "request_count: number",
  "last_requested_at: string",
].forEach((expected) => assertIncludes(types, expected, "generated Supabase types"));

[
  "export const HAS_SUPABASE_CONFIG",
].forEach((expected) => assertIncludes(supabaseClient, expected, "Supabase client config contract"));

[
  ".from(\"lifecycle_requests\")",
  ".from(\"lifecycle_request_tools\")",
  ".from(\"lifecycle_events\")",
  "throw toolUpdateError",
  "throw requestUpdateError",
  "throw eventsInsertError",
  "updateLifecycleToolStatus",
].forEach((expected) => assertIncludes(lifecycleHook, expected, "lifecycle hook persistence"));

[
  ".from(\"access_requests\")",
  "decision_note",
  "reviewer_id",
  "lifecycle_request_id",
  ".from(\"lifecycle_requests\")",
  ".from(\"lifecycle_request_tools\")",
  ".from(\"lifecycle_events\")",
  "access_request_approved",
  "manual_follow_up_created",
].forEach((expected) => assertIncludes(accessHook, expected, "access request persistence"));

[
  "currentUserId: user?.id ?? null",
  "reviewer_id: user.id",
  "reviewerId: request.reviewerId ?? user.id",
].forEach((expected) => assertIncludes(accessHook, expected, "access request reviewer ownership"));

[
  ".from(\"integration_requests\")",
  ".select(\"id, user_id, integration_id, integration_name, category, priority, connection, requested_capabilities, status, notes, request_count, last_requested_at, created_at, updated_at\")",
  ".order(\"last_requested_at\", { ascending: false })",
  ".select(\"id, request_count\")",
  ".maybeSingle()",
  ".update({",
  ".insert(payload)",
  "requested_capabilities: getRequestedCapabilities(integration)",
  "status: \"requested\"",
  "Connect Supabase Auth before saving integration demand.",
  "Connect Supabase Auth to load integration roadmap requests.",
  "HAS_SUPABASE_CONFIG",
  "Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY",
  "Configure Supabase environment variables before saving integration demand.",
  "setError(message)",
  "requestedIntegrationIds",
].forEach((expected) => assertIncludes(integrationRequestsHook, expected, "integration request persistence"));

[
  "useIntegrationRequests",
  "requestIntegration({ integration, notes })",
  "selectedIntegrationId?: string | null",
  "requestableIntegrations",
  "integration.priority !== \"live\"",
  "setSelected(selectedRequestableIntegration ? selectedIntegrationId ?? null : null)",
  "Textarea",
  "Demande non enregistrée",
  "onRequested?.()",
].forEach((expected) => assertIncludes(addIntegrationModal, expected, "add integration modal persistence"));

assert.equal(
  addIntegrationModal.includes("setTimeout"),
  false,
  "AddIntegrationModal must not fake-save integration demand with a timeout",
);

[
  "type FilterStatus = \"all\" | \"connected\" | \"available\" | \"requested\"",
  "useIntegrationRequests",
  "requestedIntegrationIds.has(integration.id)",
  "filter === \"requested\"",
  "Demandées",
  "Demandée",
  "Demandes roadmap",
  "requestedTotal",
  "requestByIntegrationId",
  "requestStatusLabel",
  "formatRequestDate",
  "integrationRequestsError",
  "Demandes d'integration non chargees",
  "Aucune integration demandee",
  "Les demandes sauvegardees apparaitront ici",
  "integrationRequest.request_count",
  "integrationRequest.last_requested_at",
  "integrationRequest.notes",
  "pendingRequestIntegrationId",
  "openIntegrationRequestModal(integration.id)",
  "selectedIntegrationId={pendingRequestIntegrationId}",
  "onRequested={() =>",
  "void fetchIntegrationRequests();",
].forEach((expected) => assertIncludes(integrationsPage, expected, "integration request visibility"));

[
  "type OwnerFilter = \"all\" | \"mine\" | \"unassigned\"",
  "request.reviewerId === currentUserId",
  "!request.reviewerId",
  "setOwnerFilter(\"mine\")",
  "setOwnerFilter(\"unassigned\")",
  "Filtre operationnel uniquement; les droits restent controles par Supabase.",
].forEach((expected) => assertIncludes(requestsPage, expected, "requests owner filter UI"));

[
  ".from(\"tools\")",
  "monthly_cost",
  "total_seats",
  "used_seats",
  "renewal_date",
  "linked_contract_id",
  "cost_allocation_percent",
  "billing_source: input.linkedContractId ? \"contract\" : \"manual\"",
  "Math.min(100, Math.max(0, input.costAllocationPercent))",
].forEach((expected) => assertIncludes(billingHook, expected, "billing persistence"));

[
  "useBillingOverview",
  "billingSummary.monthlySpend",
  "findBillingTool",
  "getToolSpendStats",
].forEach((expected) => assertIncludes(dashboardPage, expected, "dashboard billing data"));

assert.equal(
  /monthlySpend:\s*0/.test(dashboardPage),
  false,
  "Dashboard must not hardcode connected tool monthlySpend to 0",
);

assertIncludes(toolCard, "Non suivi", "tool card untracked spend label");

[
  ".from(\"integration_credentials\")",
  ".upsert({",
  "action === \"status\"",
  "connected: Boolean(credential)",
  "persist_credential",
  ".eq(\"integration_id\", \"onoff\")",
  ".eq(\"credential_type\", \"api_key\")",
].forEach((expected) => assertIncludes(listOnOffMembersFunction, expected, "OnOff server-side credential storage"));

[
  ".from(\"integration_credentials\")",
  ".delete()",
  "action === \"disconnect\"",
  ".eq(\"integration_id\", \"onoff\")",
  ".eq(\"credential_type\", \"api_key\")",
].forEach((expected) => assertIncludes(manageOnOffMemberFunction, expected, "OnOff server-side credential management"));

[
  "body: { action: \"status\" }",
  "data?.connected === true",
  "persist_credential: Boolean(apiKeyOverride)",
  "body: { action: \"disconnect\" }",
].forEach((expected) => assertIncludes(onoffHook, expected, "OnOff client credential flow"));

[
  ".from('workflow_logs')",
  ".select('id', { count: 'exact', head: true })",
  ".is('step_id', null)",
  "setTotalRuns((current) => current + 1)",
].forEach((expected) => assertIncludes(workflowHook, expected, "workflow execution logging"));

[
  "manage-integration-credential",
  "action: \"status\"",
  "action: \"upsert\"",
  "action: \"delete\"",
  "secret_value: token",
].forEach((expected) => assertIncludes(integrationCredentialsHelper, expected, "OAuth credential helper"));

[
  ".from(\"integration_credentials\")",
  ".upsert({",
  "legacyProfileTokenColumnByIntegration",
  "secret_value: secretValue",
  "return jsonResponse({ success: true, connected: Boolean(data?.id) })",
  "return jsonResponse({ success: true })",
].forEach((expected) => assertIncludes(manageIntegrationCredentialFunction, expected, "OAuth credential Edge Function"));

[
  ["src/hooks/useSlackAuth.ts", slackHook],
  ["src/hooks/useHubSpotAuth.ts", hubspotHook],
  ["src/hooks/useNotionAuth.ts", notionHook],
].forEach(([label, source]) => {
  [
    ".from(\"profiles\")",
    ".select(\"slack_token\")",
    ".select(\"hubspot_token\")",
    ".select(\"notion_token\")",
    ".update({ slack_token",
    ".update({ hubspot_token",
    ".update({ notion_token",
  ].forEach((forbidden) => {
    assert.equal(
      source.includes(forbidden),
      false,
      `${label} must not persist OAuth tokens in client-readable profile columns: ${forbidden}`,
    );
  });
});

assert.equal(
  userProfileHook.includes(".select(\"*\")"),
  false,
  "useUserProfile must not select every profile column because legacy token columns may exist",
);

[
  "slack_token",
  "hubspot_token",
  "notion_token",
].forEach((forbidden) => {
  assert.equal(
    userProfileHook.includes(forbidden),
    false,
    `useUserProfile must not include legacy credential field ${forbidden}`,
  );
});

[
  ["list-slack-users", listSlackUsersFunction, "slack"],
  ["list-hubspot-users", listHubSpotUsersFunction, "hubspot"],
  ["list-notion-users", listNotionUsersFunction, "notion"],
].forEach(([label, source, integrationId]) => {
  [
    ".from(\"integration_credentials\")",
    ".select(\"secret_value\")",
    `.eq("integration_id", "${integrationId}")`,
    ".eq(\"credential_type\", \"oauth_token\")",
    "provider_token || await getStoredOAuthToken",
  ].forEach((expected) => assertIncludes(source, expected, `${label} stored OAuth token lookup`));
});

[
  ".select('slack_token, notion_token, hubspot_token')",
  "profileTokens?.slack_token",
  "profileTokens?.hubspot_token",
  "profileTokens?.notion_token",
].forEach((forbidden) => {
  assert.equal(workflowHook.includes(forbidden), false, `workflow execution must not read OAuth tokens from profiles: ${forbidden}`);
});

[
  "localStorage.getItem('onoff_api_key')",
  "localStorage.getItem(\"onoff_api_key\")",
  "window.localStorage.setItem",
  "window.localStorage.getItem",
  ".select(\"onoff_api_key\")",
  ".update({ onoff_api_key",
].forEach((forbidden) => {
  assert.equal(onoffHook.includes(forbidden), false, `OnOff hook must not use browser/profile API-key storage: ${forbidden}`);
});

[
  "localStorage.getItem('onoff_api_key')",
  "localStorage.getItem(\"onoff_api_key\")",
  "onoff_api_key",
].forEach((forbidden) => {
  assert.equal(workflowHook.includes(forbidden), false, `workflow execution must not read OnOff API keys from client/profile storage: ${forbidden}`);
});

assertMatches(
  lifecycleHook,
  /eventsToInsert\.map\(\(event\) => \(\{[\s\S]*lifecycle_request_id: run\.id[\s\S]*event_type: event\.eventType[\s\S]*status: event\.status[\s\S]*message: event\.message/,
  "lifecycle audit insert payload",
);

console.log("Supabase roadmap persistence verification passed.");
