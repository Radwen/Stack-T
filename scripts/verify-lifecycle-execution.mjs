import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = process.cwd();
const tempDir = await mkdtemp(path.join(tmpdir(), "stack-t-lifecycle-execution-"));
const bundlePath = path.join(tempDir, "lifecycleExecution.mjs");

const baseRun = {
  mode: "onboarding",
  targetName: "Jane RevOps",
  targetEmail: "jane.revops@example.com",
  targetFirstName: "Jane",
  targetLastName: "RevOps",
  targetPersonalEmail: "jane.personal@example.com",
};

try {
  await build({
    stdin: {
      contents: `
        export {
          buildLifecycleExecutionRequest,
          getLifecycleProviderTokenStorageKey,
        } from "./src/lib/lifecycleExecution.ts";
      `,
      resolveDir: root,
      sourcefile: "lifecycle-execution-entry.ts",
      loader: "ts",
    },
    outfile: bundlePath,
    bundle: true,
    format: "esm",
    platform: "node",
    logLevel: "silent",
  });

  const {
    buildLifecycleExecutionRequest,
    getLifecycleProviderTokenStorageKey,
  } = await import(pathToFileURL(bundlePath));

  assert.equal(getLifecycleProviderTokenStorageKey("google"), "google_provider_token");
  assert.equal(getLifecycleProviderTokenStorageKey("microsoft"), "microsoft_provider_token");
  assert.equal(getLifecycleProviderTokenStorageKey("onoff"), null);

  assert.deepEqual(
    buildLifecycleExecutionRequest(baseRun, { integrationId: "google", metadata: {} }, "google-token"),
    {
      edgeFunctionName: "manage-google-user",
      body: {
        action: "create",
        provider_token: "google-token",
        firstName: "Jane",
        lastName: "RevOps",
        personalEmail: "jane.personal@example.com",
        displayName: "Jane RevOps",
      },
    },
    "Google onboarding must create through manage-google-user",
  );

  assert.equal(
    buildLifecycleExecutionRequest(baseRun, { integrationId: "google", metadata: {} }, null),
    null,
    "Google onboarding must not build a request without a provider token",
  );

  assert.deepEqual(
    buildLifecycleExecutionRequest(
      { ...baseRun, mode: "offboarding" },
      { integrationId: "microsoft", metadata: { providerUserId: "ms-user-123" } },
      "microsoft-token",
    ),
    {
      edgeFunctionName: "manage-microsoft-user",
      body: {
        action: "suspend",
        provider_token: "microsoft-token",
        userId: "ms-user-123",
      },
    },
    "Microsoft offboarding must block/suspend sign-in through manage-microsoft-user",
  );

  assert.equal(
    buildLifecycleExecutionRequest(
      { ...baseRun, mode: "offboarding" },
      { integrationId: "microsoft", metadata: { providerUserId: "ms-user-123" } },
      null,
    ),
    null,
    "Microsoft offboarding must not build a request without a provider token",
  );

  assert.equal(
    buildLifecycleExecutionRequest(
      { ...baseRun, mode: "offboarding" },
      { integrationId: "microsoft", metadata: {} },
      "microsoft-token",
    ),
    null,
    "Microsoft offboarding must not build a request without a selected provider user ID",
  );

  assert.deepEqual(
    buildLifecycleExecutionRequest(
      { ...baseRun, mode: "offboarding" },
      { integrationId: "onoff", metadata: { providerUserId: "onoff-member-123" } },
      null,
    ),
    {
      edgeFunctionName: "manage-onoff-member",
      body: {
        action: "delete_member",
        memberId: "onoff-member-123",
      },
    },
    "OnOff offboarding must delete the selected member through manage-onoff-member",
  );

  assert.equal(
    buildLifecycleExecutionRequest(baseRun, { integrationId: "onoff", metadata: { providerUserId: "onoff-member-123" } }, null),
    null,
    "OnOff onboarding must never map to delete_member",
  );

  assert.equal(
    buildLifecycleExecutionRequest(
      { ...baseRun, mode: "offboarding" },
      { integrationId: "onoff", metadata: {} },
      null,
    ),
    null,
    "OnOff offboarding must not build delete_member without a selected member ID",
  );

  assert.equal(
    buildLifecycleExecutionRequest(baseRun, { integrationId: "hubspot", metadata: {} }, null),
    null,
    "Unsupported lifecycle integrations must not build executable requests",
  );

  console.log("Lifecycle execution mapping verification passed.");
} finally {
  await rm(tempDir, { recursive: true, force: true });
}
