import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();

const frontendKeys = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "VITE_GOOGLE_CLIENT_ID",
  "VITE_MICROSOFT_CLIENT_ID",
  "VITE_NOTION_CLIENT_ID",
  "VITE_DEV_AUTH_BYPASS",
  "VITE_DEV_ADMIN_EMAIL",
];

const functionSecretKeys = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "FRONTEND_URL",
  "HUBSPOT_CLIENT_ID",
  "HUBSPOT_CLIENT_SECRET",
  "SLACK_CLIENT_ID",
  "SLACK_CLIENT_SECRET",
  "NOTION_CLIENT_ID",
  "NOTION_CLIENT_SECRET",
  "OPENAI_API_KEY",
  "MISTRAL_API_KEY",
];

async function read(relativePath) {
  return readFile(path.join(root, relativePath), "utf8");
}

function parseEnvKeys(source, label) {
  const keys = [];
  for (const line of source.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const match = trimmed.match(/^([A-Z0-9_]+)=/);
    assert.ok(match, `${label} has a non-env assignment line: ${line}`);
    keys.push(match[1]);
  }
  return keys;
}

function assertNoDuplicates(keys, label) {
  const seen = new Set();
  const duplicates = keys.filter((key) => {
    if (seen.has(key)) {
      return true;
    }
    seen.add(key);
    return false;
  });
  assert.deepEqual(duplicates, [], `${label} contains duplicate env keys`);
}

const [
  rootEnvExample,
  functionEnvExample,
  readme,
  securityDocs,
  adapterStandard,
  agentsInstructions,
  slackModal,
  sourceEnvRefs,
] = await Promise.all([
  read(".env.example"),
  read("supabase/functions/.env.example"),
  read("README.md"),
  read("docs/security/ENVIRONMENT.md"),
  read("docs/integrations/ADAPTER_STANDARD.md"),
  read("AGENTS.md"),
  read("src/components/modals/SlackWorkspaceModal.tsx"),
  read("src/integrations/supabase/client.ts")
    .then(async (source) => source + "\n" + await read("src/lib/devAuth.ts"))
    .then(async (source) => source + "\n" + await read("src/hooks/useContracts.ts"))
    .then(async (source) => source + "\n" + await read("src/hooks/useGoogleAuth.ts"))
    .then(async (source) => source + "\n" + await read("src/hooks/useMicrosoftAuth.ts"))
    .then(async (source) => source + "\n" + await read("src/hooks/useHubSpotAuth.ts"))
    .then(async (source) => source + "\n" + await read("src/hooks/useNotionAuth.ts"))
    .then(async (source) => source + "\n" + await read("src/hooks/useSlackAuth.ts"))
    .then(async (source) => source + "\n" + await read("src/hooks/useLifecycleRequests.ts")),
]);

const rootKeys = parseEnvKeys(rootEnvExample, ".env.example");
const functionKeys = parseEnvKeys(functionEnvExample, "supabase/functions/.env.example");

assertNoDuplicates(rootKeys, ".env.example");
assertNoDuplicates(functionKeys, "supabase/functions/.env.example");

for (const key of frontendKeys) {
  assert.ok(rootKeys.includes(key), `.env.example missing frontend key ${key}`);
}

for (const key of functionSecretKeys) {
  assert.ok(rootKeys.includes(key), `.env.example missing Edge Function key ${key}`);
  assert.ok(functionKeys.includes(key), `supabase/functions/.env.example missing ${key}`);
}

const viteBuiltInKeys = new Set(["DEV", "PROD", "MODE", "BASE_URL", "SSR"]);
const referencedFrontendKeys = [...sourceEnvRefs.matchAll(/import\.meta\.env\.([A-Z0-9_]+)/g)]
  .map((match) => match[1])
  .filter((key) => !viteBuiltInKeys.has(key));
for (const key of referencedFrontendKeys) {
  assert.ok(rootKeys.includes(key), `.env.example missing referenced frontend key ${key}`);
}

const hardcodedSlackClientPattern = /\b\d{10,}\.\d{10,}\b/;
assert.equal(
  hardcodedSlackClientPattern.test(slackModal),
  false,
  "Slack modal must not include a hardcoded Slack client ID fallback",
);

assert.ok(
  readme.includes("VITE_DEV_AUTH_BYPASS=true npm run dev"),
  "README local dev auth command must use VITE_DEV_AUTH_BYPASS",
);
assert.equal(
  readme.includes("VITE_ENABLE_DEV_AUTH"),
  false,
  "README must not mention stale VITE_ENABLE_DEV_AUTH",
);

[
  securityDocs,
  adapterStandard,
  agentsInstructions,
].forEach((source, index) => {
  const label = ["docs/security/ENVIRONMENT.md", "docs/integrations/ADAPTER_STANDARD.md", "AGENTS.md"][index];
  assert.ok(source.includes("integration_credentials"), `${label} must document server-side integration credential storage`);
  assert.ok(source.includes("profile"), `${label} must mention avoiding client-readable profile credential storage`);
  assert.ok(source.includes("return_url") || source.includes("state"), `${label} must document OAuth callback return_url/state safety`);
});

console.log("Environment security verification passed.");
