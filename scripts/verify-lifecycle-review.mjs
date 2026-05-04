import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const lifecycleSource = await readFile(path.join(root, "src/pages/Lifecycle.tsx"), "utf8");
const lifecycleHookSource = await readFile(path.join(root, "src/hooks/useLifecycleRequests.ts"), "utf8");
const lifecycleExecutionSource = await readFile(path.join(root, "src/lib/lifecycleExecution.ts"), "utf8");
const backlogSource = await readFile(path.join(root, "docs/ISSUE_BACKLOG.md"), "utf8");

[
  "function getOffboardingSemantics",
  "offboardingAccountIssues",
  "Compte integration manquant",
  "Compte cible",
  "Action prevue",
  "ID: {selectedProviderUser.id}",
  "isMissingOffboardingAccount",
  "Execution bloquee: aucun compte integration exact",
  "providerUserName",
  "offboardingSemantics",
  "Charger OnOff",
  "Suppression OnOff Business",
].forEach((expected) => {
  assert.ok(lifecycleSource.includes(expected), `Lifecycle review confidence missing: ${expected}`);
});

[
  "buildLifecycleExecutionRequest",
  "getLifecycleProviderTokenStorageKey",
].forEach((expected) => {
  assert.ok(lifecycleHookSource.includes(expected), `Lifecycle execution hook missing: ${expected}`);
});

[
  "manage-onoff-member",
  "delete_member",
  "memberId",
].forEach((expected) => {
  assert.ok(lifecycleExecutionSource.includes(expected), `Lifecycle execution helper missing: ${expected}`);
});

assert.match(
  lifecycleSource,
  /readiness\.label === "Executable" && !isMissingOffboardingAccount/,
  "Offboarding tools must not stay executable when the provider account match is missing",
);

assert.match(
  lifecycleSource,
  /offboardingAccountIssues\.length === 0/,
  "Preparing an offboarding run must require no account-match issues",
);

[
  "### STK-006: Improve offboarding review confidence",
  "Status: done locally",
  "provider user ID",
  "destructive/suspend semantics",
  "OnOff members are available in the offboarding user picker",
].forEach((expected) => {
  assert.ok(backlogSource.includes(expected), `Backlog STK-006 evidence missing: ${expected}`);
});

console.log("Lifecycle review confidence verification passed.");
