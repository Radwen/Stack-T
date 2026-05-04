import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const allowedIntegrations = new Set(["slack", "hubspot", "notion"]);
const allowedCredentialTypes = new Set(["oauth_token"]);
const legacyProfileTokenColumnByIntegration: Record<string, string> = {
  slack: "slack_token",
  hubspot: "hubspot_token",
  notion: "notion_token",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(
    JSON.stringify(body),
    {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    },
  );
}

function getBearerToken(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return null;
  }

  return authHeader.replace("Bearer ", "");
}

async function verifyCaller(req: Request) {
  const token = getBearerToken(req);
  if (!token) {
    return { error: jsonResponse({ error: "Missing authorization header" }, 401) };
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !serviceRoleKey) {
    return { error: jsonResponse({ error: "Supabase function secrets are not configured" }, 500) };
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { data: { user }, error: userError } = await supabase.auth.getUser(token);

  if (userError || !user) {
    return { error: jsonResponse({ error: "Invalid token" }, 401) };
  }

  return { user, supabase };
}

function validateIntegration(input: unknown) {
  const integrationId = typeof input === "string" ? input : "";
  if (!allowedIntegrations.has(integrationId)) {
    throw new Error("Unsupported integration");
  }

  return integrationId;
}

function validateCredentialType(input: unknown) {
  const credentialType = typeof input === "string" ? input : "oauth_token";
  if (!allowedCredentialTypes.has(credentialType)) {
    throw new Error("Unsupported credential type");
  }

  return credentialType;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authResult = await verifyCaller(req);
    if (authResult.error) {
      return authResult.error;
    }

    const body = await req.json();
    const action = typeof body.action === "string" ? body.action : "";
    const integrationId = validateIntegration(body.integration_id);
    const credentialType = validateCredentialType(body.credential_type);

    if (action === "status") {
      const { data, error } = await authResult.supabase
        .from("integration_credentials")
        .select("id")
        .eq("user_id", authResult.user.id)
        .eq("integration_id", integrationId)
        .eq("credential_type", credentialType)
        .maybeSingle();

      if (error) {
        console.error("Integration credential status lookup failed:", error.message);
        throw new Error("Unable to load integration credential status");
      }

      return jsonResponse({ success: true, connected: Boolean(data?.id) });
    }

    if (action === "upsert") {
      const secretValue = typeof body.secret_value === "string" ? body.secret_value.trim() : "";
      if (!secretValue) {
        return jsonResponse({ error: "Missing secret_value" }, 400);
      }

      const { error } = await authResult.supabase
        .from("integration_credentials")
        .upsert({
          user_id: authResult.user.id,
          integration_id: integrationId,
          credential_type: credentialType,
          secret_value: secretValue,
        }, {
          onConflict: "user_id,integration_id,credential_type",
        });

      if (error) {
        console.error("Integration credential upsert failed:", error.message);
        throw new Error("Unable to store integration credential");
      }

      const legacyColumn = legacyProfileTokenColumnByIntegration[integrationId];
      if (legacyColumn) {
        await authResult.supabase
          .from("profiles")
          .update({ [legacyColumn]: null })
          .eq("user_id", authResult.user.id);
      }

      return jsonResponse({ success: true });
    }

    if (action === "delete") {
      const { error } = await authResult.supabase
        .from("integration_credentials")
        .delete()
        .eq("user_id", authResult.user.id)
        .eq("integration_id", integrationId)
        .eq("credential_type", credentialType);

      if (error) {
        console.error("Integration credential delete failed:", error.message);
        throw new Error("Unable to remove integration credential");
      }

      const legacyColumn = legacyProfileTokenColumnByIntegration[integrationId];
      if (legacyColumn) {
        await authResult.supabase
          .from("profiles")
          .update({ [legacyColumn]: null })
          .eq("user_id", authResult.user.id);
      }

      return jsonResponse({ success: true });
    }

    return jsonResponse({ error: "Unsupported action" }, 400);
  } catch (error) {
    console.error("manage-integration-credential error:", error instanceof Error ? error.message : error);
    return jsonResponse(
      { error: error instanceof Error ? error.message : "Unknown error" },
      500,
    );
  }
});
