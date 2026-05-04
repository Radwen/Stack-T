import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const migrationsDir = path.join(root, "supabase/migrations");

const migrationFiles = (await readdir(migrationsDir))
  .filter((file) => file.endsWith(".sql"))
  .sort();

assert.ok(migrationFiles.length > 0, "No Supabase migrations found");

const seenTimestamps = new Set();
for (const file of migrationFiles) {
  const timestamp = file.slice(0, 14);
  assert.match(file, /^\d{14}_[a-zA-Z0-9_.-]+\.sql$/, `Migration filename is not timestamped: ${file}`);
  assert.equal(seenTimestamps.has(timestamp), false, `Duplicate migration timestamp: ${timestamp}`);
  seenTimestamps.add(timestamp);
}

const migrationSources = await Promise.all(
  migrationFiles.map(async (file) => ({
    file,
    source: await readFile(path.join(migrationsDir, file), "utf8"),
  })),
);

const combinedMigrations = migrationSources
  .map(({ file, source }) => `-- ${file}\n${source}`)
  .join("\n\n");

const publicTableNames = new Set(
  [...combinedMigrations.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?public\.([a-zA-Z0-9_]+)/gi)]
    .map((match) => match[1]),
);

assert.ok(publicTableNames.size > 0, "No public tables found in migrations");

for (const tableName of publicTableNames) {
  const rlsPattern = new RegExp(
    `ALTER\\s+TABLE\\s+(?:IF\\s+EXISTS\\s+)?public\\.${tableName}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`,
    "i",
  );

  assert.ok(
    rlsPattern.test(combinedMigrations),
    `public.${tableName} is created in migrations but never enables RLS`,
  );
}

const sensitiveTables = [
  "contracts",
  "integration_credentials",
  "integration_requests",
  "lifecycle_events",
  "lifecycle_request_tools",
  "lifecycle_requests",
  "tools",
  "workflow_logs",
];

for (const tableName of sensitiveTables) {
  assert.ok(publicTableNames.has(tableName), `Expected sensitive table public.${tableName} missing from migrations`);
}

const integrationRequestsMigration = migrationSources.find(({ file }) => file.includes("create_integration_requests"));
assert.ok(integrationRequestsMigration, "Missing create_integration_requests migration");

[
  "ALTER TABLE public.integration_requests ENABLE ROW LEVEL SECURITY",
  "TO authenticated",
  "WITH CHECK ((select auth.uid()) IS NOT NULL AND (select auth.uid()) = user_id)",
  "USING ((select auth.uid()) IS NOT NULL AND (select auth.uid()) = user_id)",
  "UNIQUE (user_id, integration_id)",
].forEach((expected) => {
  assert.ok(
    integrationRequestsMigration.source.includes(expected),
    `integration_requests migration missing safe ownership/RLS contract: ${expected}`,
  );
});

[
  "secret",
  "token",
  "api_key",
  "password",
  "client_secret",
].forEach((forbiddenColumn) => {
  const columnPattern = new RegExp(`\\b${forbiddenColumn}\\b\\s+(?:TEXT|VARCHAR|JSON|JSONB)`, "i");
  assert.equal(
    columnPattern.test(integrationRequestsMigration.source),
    false,
    `integration_requests must not store secret-like column ${forbiddenColumn}`,
  );
});

const integrationCredentialsMigration = migrationSources.find(({ file }) => file.includes("add_integration_credentials"));
assert.ok(integrationCredentialsMigration, "Missing add_integration_credentials migration");

assert.equal(
  /CREATE\s+POLICY[\s\S]+ON\s+public\.integration_credentials/i.test(integrationCredentialsMigration.source),
  false,
  "integration_credentials should not add client policies; Edge Functions should use service-role after caller auth",
);

assert.ok(
  /COMMENT\s+ON\s+TABLE\s+public\.integration_credentials[\s\S]+No client SELECT policy/i.test(integrationCredentialsMigration.source),
  "integration_credentials migration should document that clients cannot select stored secrets",
);

const oauthCredentialMigration = migrationSources.find(({ file }) => file.includes("move_oauth_tokens_to_integration_credentials"));
assert.ok(oauthCredentialMigration, "Missing move_oauth_tokens_to_integration_credentials migration");

[
  "INSERT INTO public.integration_credentials",
  "'slack'",
  "'hubspot'",
  "'notion'",
  "'oauth_token'",
  "ON CONFLICT (user_id, integration_id, credential_type)",
  "UPDATE public.profiles",
  "slack_token = NULL",
  "hubspot_token = NULL",
  "notion_token = NULL",
].forEach((expected) => {
  assert.ok(
    oauthCredentialMigration.source.includes(expected),
    `OAuth credential migration missing: ${expected}`,
  );
});

const billingConstraintMigration = migrationSources.find(({ file }) => file.includes("harden_tools_billing_constraints"));
assert.ok(billingConstraintMigration, "Missing harden_tools_billing_constraints migration");

[
  "tools_monthly_cost_non_negative",
  "tools_total_seats_non_negative",
  "tools_used_seats_non_negative",
  "tools_used_seats_not_above_total",
  "monthly_cost IS NULL OR monthly_cost >= 0",
  "total_seats IS NULL OR total_seats >= 0",
  "used_seats IS NULL OR used_seats >= 0",
  "used_seats <= total_seats",
].forEach((expected) => {
  assert.ok(
    billingConstraintMigration.source.includes(expected),
    `tools billing constraint migration missing: ${expected}`,
  );
});

const activePolicies = new Map();

for (const { file, source } of migrationSources) {
  for (const statement of source.split(";")) {
    const dropMatch = statement.match(/DROP\s+POLICY\s+(?:IF\s+EXISTS\s+)?"([^"]+)"\s+ON\s+public\.([a-zA-Z0-9_]+)/i);
    if (dropMatch) {
      activePolicies.delete(`${dropMatch[2]}:${dropMatch[1]}`);
      continue;
    }

    const createMatch = statement.match(/CREATE\s+POLICY\s+"([^"]+)"[\s\S]+?ON\s+public\.([a-zA-Z0-9_]+)/i);
    if (createMatch) {
      activePolicies.set(`${createMatch[2]}:${createMatch[1]}`, {
        file,
        policy: createMatch[1],
        source: statement,
        table: createMatch[2],
      });
    }
  }
}

const broadPublicPolicies = [...activePolicies.values()]
  .filter(({ source }) => /(?:USING|WITH\s+CHECK)\s*\(\s*true\s*\)/i.test(source))
  .map(({ file, policy, table }) => ({ file, policy, table }));

assert.deepEqual(
  broadPublicPolicies,
  [],
  `Broad public RLS policies found: ${broadPublicPolicies.map(({ table, policy }) => `${table}:${policy}`).join(", ")}`,
);

console.log("Supabase static migration verification passed.");
