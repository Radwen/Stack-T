import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";

const port = Number(process.env.STACK_T_INTEGRATIONS_SMOKE_PORT ?? 18081);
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
        VITE_DEV_ADMIN_EMAIL: "integrations-smoke-admin@stack-t.local",
        VITE_SUPABASE_URL: "",
        VITE_SUPABASE_PUBLISHABLE_KEY: "",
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

async function expectVisible(locator, label) {
  const isVisible = await locator.isVisible().catch(() => false);
  if (!isVisible) {
    throw new Error(`Expected visible: ${label}`);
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
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const pageErrors = [];

  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  await page.goto(`${baseUrl}/dashboard/integrations`, { waitUntil: "networkidle" });

  await expectVisible(page.getByRole("heading", { name: "Intégrations" }), "Integrations heading");
  await expectVisible(page.getByRole("button", { name: /Demandées/ }), "requested filter");
  await expectVisible(
    page.getByText("Demandes d'integration non chargees"),
    "Supabase config/auth warning",
  );

  await page.getByRole("button", { name: /Demandées/ }).click();
  const requestedEmptyVisible = await page.getByText("Aucune integration demandee").isVisible().catch(() => false);
  const requestedBlockedVisible = await page
    .getByText("Demandes d'integration non chargees")
    .isVisible()
    .catch(() => false);
  if (!requestedEmptyVisible && !requestedBlockedVisible) {
    throw new Error("Expected visible: requested empty or blocked state");
  }

  await page.getByRole("button", { name: /^Toutes/ }).click();
  const zendeskCard = page.locator('[class*="shadow-card"]').filter({ hasText: "Zendesk" }).first();
  await expectVisible(zendeskCard, "Zendesk planned catalog card");
  await zendeskCard.getByRole("button", { name: /Demander|Redemander/ }).click();

  const dialog = page.getByRole("dialog");
  await expectVisible(dialog, "request integration dialog");
  await expectVisible(dialog.getByLabel("Contexte"), "request context field");
  const googleInRequestDialog = await dialog.getByRole("button", { name: /Google Workspace/ }).count();
  if (googleInRequestDialog !== 0) {
    throw new Error("Live connectors should not appear in the roadmap request modal");
  }

  const selectedZendeskCount = await dialog.locator("button.border-primary").filter({ hasText: "Zendesk" }).count();
  if (selectedZendeskCount !== 1) {
    throw new Error(`Expected Zendesk to be preselected exactly once, found ${selectedZendeskCount}`);
  }

  if (pageErrors.length > 0) {
    throw new Error(`Unexpected page errors: ${pageErrors.join("; ")}`);
  }

  await browser.close();
  console.log("Integrations UI smoke verification passed.");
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
