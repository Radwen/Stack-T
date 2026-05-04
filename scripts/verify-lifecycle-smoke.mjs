import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";

const port = Number(process.env.STACK_T_SMOKE_PORT ?? 18080);
const baseUrl = `http://127.0.0.1:${port}`;

function startDevServer() {
  return spawn(
    "npm",
    ["run", "dev", "--", "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
    {
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        VITE_DEV_AUTH_BYPASS: "true",
        VITE_DEV_ADMIN_EMAIL: "smoke-admin@stack-t.local",
        VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL || "https://placeholder.supabase.co",
        VITE_SUPABASE_PUBLISHABLE_KEY: process.env.VITE_SUPABASE_PUBLISHABLE_KEY || "placeholder-publishable-key",
      },
    },
  );
}

async function waitForServer(child) {
  const deadline = Date.now() + 30_000;
  let lastError = "";

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Vite dev server exited early with code ${child.exitCode}`);
    }

    try {
      const response = await fetch(baseUrl);
      if (response.ok) {
        return;
      }
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(`Timed out waiting for ${baseUrl}: ${lastError}`);
}

function buildRun(id, toolId, status = "manual_required", isExecutable = false, toolOverrides = {}) {
  const now = new Date().toISOString();
  const tool = {
    id: toolId,
    integrationId: "hubspot",
    integrationName: "HubSpot",
    capabilityKey: "createUser",
    capabilityStatus: "partial",
    actionLabel: "Suivi manuel",
    isExecutable,
    executionStatus: status,
    executionDetail: "Smoke test manual follow-up.",
    metadata: {},
    ...toolOverrides,
  };

  return {
    id,
    mode: "offboarding",
    targetName: "Smoke Test",
    targetEmail: "smoke.test@example.com",
    targetFirstName: "Smoke",
    targetLastName: "Test",
    targetPersonalEmail: "",
    targetWorkEmail: "smoke.test@example.com",
    status: "blocked",
    selectedToolCount: 1,
    executableToolCount: tool.isExecutable ? 1 : 0,
    manualToolCount: tool.isExecutable ? 0 : 1,
    createdAt: now,
    tools: [tool],
    events: [{
      id: `${id}-event`,
      lifecycleRequestToolId: null,
      eventType: "request_prepared",
      status: "info",
      message: "Smoke run prepared.",
      createdAt: now,
    }],
  };
}

async function seedAndOpenRun(page, run) {
  await page.addInitScript((seedRun) => {
    localStorage.setItem("stack-t:lifecycle-runs", JSON.stringify([seedRun]));
  }, run);

  await page.goto(`${baseUrl}/dashboard/lifecycle/${run.id}`, { waitUntil: "networkidle" });
}

async function openLifecycleWithOnOffMember(page) {
  await page.route("**/functions/v1/list-onoff-members", async (route) => {
    const body = route.request().postDataJSON();

    if (body?.action === "status") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, connected: true }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        members: [{
          id: "onoff-member-picker-123",
          firstName: "Olivia",
          lastName: "OnOff",
          name: "Olivia OnOff",
          email: "olivia.onoff@example.com",
          role: "Sales",
          departmentIdRefs: [],
          numberIdRefs: [],
          isActive: true,
        }],
        meta: { total: 1, nextOffset: null },
      }),
    });
  });

  await page.goto(`${baseUrl}/dashboard/lifecycle`, { waitUntil: "networkidle" });
}

async function assertStoredRun(page, runId, expectedStatus, expectedMessagePart) {
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("stack-t:lifecycle-runs") || "[]"));
  const updated = stored.find((item) => item.id === runId);

  if (!updated) {
    throw new Error(`Run ${runId} was not persisted`);
  }

  if (updated.tools[0].executionStatus !== expectedStatus) {
    throw new Error(`Expected ${expectedStatus}, got ${updated.tools[0].executionStatus}`);
  }

  if (!updated.events.some((event) => event.eventType === "status_changed")) {
    throw new Error("Missing status_changed audit event");
  }

  if (expectedMessagePart && !updated.events.some((event) => event.message.includes(expectedMessagePart))) {
    throw new Error(`Missing audit note containing: ${expectedMessagePart}`);
  }
}

async function assertStoredTool(page, runId, expectedTool) {
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("stack-t:lifecycle-runs") || "[]"));
  const updated = stored.find((item) => item.id === runId);

  if (!updated) {
    throw new Error(`Run ${runId} was not persisted`);
  }

  const tool = updated.tools[0];
  for (const [key, value] of Object.entries(expectedTool)) {
    if (tool[key] !== value) {
      throw new Error(`Expected tool.${key}=${value}, got ${tool[key]}`);
    }
  }
}

const server = startDevServer();
let serverOutput = "";
let browser;
server.stdout.on("data", (chunk) => {
  serverOutput += chunk.toString();
});
server.stderr.on("data", (chunk) => {
  serverOutput += chunk.toString();
});

try {
  await waitForServer(server);

  browser = await chromium.launch({ headless: true });

  const doneRun = buildRun("lifecycle-smoke-done", "tool-done");
  const donePage = await browser.newPage();
  await seedAndOpenRun(donePage, doneRun);
  await donePage.getByPlaceholder("Ex: licence retiree dans HubSpot").fill("ticket IT-123");
  await donePage.getByRole("button", { name: "Marquer fait" }).click();
  await donePage.getByText("Suivi manuel marque comme termine").waitFor({ timeout: 5000 });
  await assertStoredRun(donePage, doneRun.id, "succeeded", "ticket IT-123");
  await donePage.close();

  const skipRun = buildRun("lifecycle-smoke-skip", "tool-skip");
  const skipPage = await browser.newPage();
  await seedAndOpenRun(skipPage, skipRun);
  await skipPage.getByRole("button", { name: "Ignorer" }).click();
  await skipPage.getByText("Action ignoree dans le run").waitFor({ timeout: 5000 });
  await assertStoredRun(skipPage, skipRun.id, "skipped");
  await skipPage.close();

  const retryRun = buildRun("lifecycle-smoke-retry", "tool-retry", "blocked", true);
  const retryPage = await browser.newPage();
  await seedAndOpenRun(retryPage, retryRun);
  await retryPage.getByPlaceholder("Ex: licence retiree dans HubSpot").fill("retry after OAuth reconnect");
  await retryPage.getByRole("button", { name: "Reessayer" }).click();
  await retryPage.getByText("Retry bloque: verifie la session ou l'integration").waitFor({ timeout: 5000 });
  await assertStoredRun(retryPage, retryRun.id, "blocked", "retry after OAuth reconnect");
  await retryPage.close();

  const onoffRun = buildRun("lifecycle-smoke-onoff", "tool-onoff", "prepared", true, {
    integrationId: "onoff",
    integrationName: "OnOff Business",
    capabilityKey: "deleteUser",
    capabilityStatus: "live",
    actionLabel: "Supprimer ou retirer l'acces",
    executionDetail: "Suppression membre disponible via Edge Function OnOff.",
    metadata: {
      providerUserId: "onoff-member-123",
      providerUserEmail: "smoke.test@example.com",
      providerUserName: "Smoke Test",
      offboardingSemantics: {
        label: "Suppression OnOff Business",
        detail: "Le membre est supprime via l'API OnOff; reassigner les numeros avant execution si necessaire.",
      },
    },
  });
  const onoffPage = await browser.newPage();
  await seedAndOpenRun(onoffPage, onoffRun);
  await onoffPage.getByRole("button", { name: "Executer actions reelles" }).click();
  await onoffPage.getByText("Execution bloquee: connexion ou donnees integration manquantes").waitFor({ timeout: 5000 });
  await assertStoredRun(onoffPage, onoffRun.id, "blocked");
  await assertStoredTool(onoffPage, onoffRun.id, {
    integrationId: "onoff",
    capabilityKey: "deleteUser",
  });
  await onoffPage.close();

  const pickerPage = await browser.newPage();
  await openLifecycleWithOnOffMember(pickerPage);
  await pickerPage.getByRole("button", { name: "Offboarding" }).click();
  await pickerPage.getByRole("button", { name: "Charger OnOff" }).click();
  await pickerPage.getByText("Olivia OnOff").waitFor({ timeout: 5000 });
  await pickerPage.getByRole("button", { name: "Choisir" }).click();
  await pickerPage.getByRole("button", { name: "Continuer" }).click();
  await pickerPage.getByRole("row", { name: /OnOff Business/ }).waitFor({ timeout: 5000 });
  const googleRows = await pickerPage.getByRole("row", { name: /Google Workspace/ }).count();
  const microsoftRows = await pickerPage.getByRole("row", { name: /Microsoft 365/ }).count();
  if (googleRows > 0 || microsoftRows > 0) {
    throw new Error("Offboarding tools step must only show tools where the selected user has a detected account");
  }
  await pickerPage.getByText("Delete: Live").waitFor({ timeout: 5000 });
  await pickerPage.close();

  await browser.close();
  console.log("Lifecycle smoke verification passed.");
} catch (error) {
  console.error(error);
  await browser?.close().catch(() => undefined);
  if (serverOutput) {
    console.error("\nVite output:\n", serverOutput);
  }
  process.exitCode = 1;
} finally {
  server.kill("SIGTERM");
}
