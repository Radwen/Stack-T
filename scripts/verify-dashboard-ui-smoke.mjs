import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";

const port = Number(process.env.STACK_T_DASHBOARD_SMOKE_PORT ?? 18084);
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
        VITE_DEV_ADMIN_EMAIL: "dashboard-smoke-admin@stack-t.local",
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

async function expectVisible(locator, label) {
  try {
    await locator.waitFor({ state: "visible", timeout: 5000 });
  } catch {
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

  await page.goto(`${baseUrl}/dashboard`, { waitUntil: "networkidle" });

  await expectVisible(page.locator("h1").filter({ hasText: "Bibliothèque" }), "Dashboard heading");
  await expectVisible(
    page.getByText("Connect Supabase Auth to load real billing data from the tools table."),
    "real billing data warning",
  );
  await expectVisible(page.getByText("Dépenses mensuelles"), "monthly spend card");
  await expectVisible(page.getByText("Non suivi").first(), "untracked spend label");
  await expectVisible(page.getByText("Connectez Supabase ou ajoutez des coûts"), "dashboard spend source subtitle");

  if (pageErrors.length > 0) {
    throw new Error(`Unexpected page errors: ${pageErrors.join("; ")}`);
  }

  await browser.close();
  console.log("Dashboard UI smoke verification passed.");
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
