import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();

const functionsRequiringCallerAuth = [
  "list-google-users",
  "manage-google-user",
  "list-microsoft-users",
  "manage-microsoft-user",
  "list-slack-users",
  "list-hubspot-users",
  "list-notion-users",
  "manage-integration-credential",
  "list-onoff-members",
  "manage-onoff-member",
  "process-contract-ocr",
  "scan-contract-terms",
  "generate-non-renewal-email",
];

const adminActionFunctions = [
  "manage-google-user",
  "manage-microsoft-user",
  "list-onoff-members",
  "manage-onoff-member",
];

const publicOAuthCallbackFunctions = [
  "hubspot-oauth",
  "slack-oauth",
  "notion-oauth",
];

const sensitiveLogPatterns = [
  /console\.(log|warn|error)\([^)]*provider_token/i,
  /console\.(log|warn|error)\([^)]*api_key/i,
  /console\.(log|warn|error)\([^)]*authorization/i,
  /console\.(log|warn|error)\([^)]*SUPABASE_SERVICE_ROLE_KEY/i,
];

async function readFunction(functionName) {
  return readFile(path.join(root, "supabase/functions", functionName, "index.ts"), "utf8");
}

for (const functionName of functionsRequiringCallerAuth) {
  const source = await readFunction(functionName);

  assert.match(
    source,
    /req\.headers\.get\(["']Authorization["']\)/,
    `${functionName} must read the caller Authorization header`,
  );
  assert.match(
    source,
    /supabase\.auth\.getUser\(/,
    `${functionName} must verify the caller with supabase.auth.getUser`,
  );
  assert.match(
    source,
    /SUPABASE_SERVICE_ROLE_KEY/,
    `${functionName} must keep privileged Supabase access server-side only`,
  );

  for (const pattern of sensitiveLogPatterns) {
    assert.equal(
      pattern.test(source),
      false,
      `${functionName} must not log provider tokens, API keys, Authorization headers, or service-role keys`,
    );
  }
}

for (const functionName of adminActionFunctions) {
  const source = await readFunction(functionName);

  assert.match(
    source,
    /from\(["']user_roles["']\)/,
    `${functionName} must check user_roles before sensitive integration actions`,
  );
  assert.match(
    source,
    /\.in\(["']role["'],\s*\[\s*["']admin["'],\s*["']manager["']\s*\]\)/s,
    `${functionName} must restrict sensitive integration actions to admin or manager roles`,
  );
}

for (const functionName of publicOAuthCallbackFunctions) {
  const source = await readFunction(functionName);

  assert.doesNotMatch(
    source,
    /supabase\.auth\.getUser\(/,
    `${functionName} is an OAuth callback/bootstrap function and should not require an app session token`,
  );
  assert.match(
    source,
    /function\s+getSafeReturnUrl\(/,
    `${functionName} must validate OAuth return_url/state before redirecting back to the browser`,
  );
  assert.match(
    source,
    /getSafeReturnUrl\(url\.searchParams\.get\(["']state["']\),\s*defaultFrontendUrl\)/,
    `${functionName} must sanitize OAuth callback state before building frontend redirects`,
  );
  assert.doesNotMatch(
    source,
    /console\.(log|warn|error)\([^)]*tokenData/i,
    `${functionName} must not log raw OAuth token exchange payloads`,
  );
}

console.log("Edge Function security verification passed.");
