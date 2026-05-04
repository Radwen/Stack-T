import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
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

async function verifyAdminOrManager(req: Request) {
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

  const { data: roleData } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .in("role", ["admin", "manager"]);

  if (roleData && roleData.length > 0) {
    return { user, supabase };
  }

  const { data: anyRoles } = await supabase
    .from("user_roles")
    .select("id")
    .limit(1);

  if (anyRoles && anyRoles.length > 0) {
    return { error: jsonResponse({ error: "Admin or manager access required" }, 403) };
  }

  return { user, supabase };
}

async function getStoredOnOffApiKey(
  supabase: ReturnType<typeof createClient>,
  userId: string,
) {
  const { data, error } = await supabase
    .from("integration_credentials")
    .select("secret_value")
    .eq("user_id", userId)
    .eq("integration_id", "onoff")
    .eq("credential_type", "api_key")
    .maybeSingle();

  if (error) {
    console.error("OnOff credential lookup failed:", error.message);
    return null;
  }

  return typeof data?.secret_value === "string" ? data.secret_value : null;
}

async function storeOnOffApiKey(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  apiKey: string,
) {
  const { error } = await supabase
    .from("integration_credentials")
    .upsert({
      user_id: userId,
      integration_id: "onoff",
      credential_type: "api_key",
      secret_value: apiKey,
    }, {
      onConflict: "user_id,integration_id,credential_type",
    });

  if (error) {
    console.error("OnOff credential upsert failed:", error.message);
    throw new Error("Unable to store OnOff credential");
  }
}

async function parseResponse(response: Response) {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function getErrorMessage(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    const error = record.error;

    if (error && typeof error === "object") {
      const errorRecord = error as Record<string, unknown>;
      if (typeof errorRecord.message === "string" && errorRecord.message.trim()) {
        return errorRecord.message;
      }
    }

    if (typeof record.message === "string" && record.message.trim()) {
      return record.message;
    }
  }

  if (typeof payload === "string" && payload.trim()) {
    return payload;
  }

  return fallback;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authResult = await verifyAdminOrManager(req);
    if (authResult.error) {
      return authResult.error;
    }

    const { action, api_key, offset, limit, persist_credential } = await req.json();

    if (action === "status") {
      const credential = await getStoredOnOffApiKey(authResult.supabase, authResult.user.id);
      return jsonResponse({
        success: true,
        connected: Boolean(credential),
      });
    }

    const apiKey = api_key || await getStoredOnOffApiKey(authResult.supabase, authResult.user.id);

    if (!apiKey) {
      return jsonResponse({ error: "Missing api_key" }, 400);
    }

    const url = new URL("https://public-apigateway.onoffapp.net/api/v1/members");
    if (offset) {
      url.searchParams.set("offset", String(offset));
    }
    if (limit) {
      url.searchParams.set("limit", String(limit));
    }

    const response = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "Accept": "application/json",
        "X-API-Key": apiKey,
      },
    });

    const data = await parseResponse(response);

    if (!response.ok) {
      console.error("OnOff members API error status:", response.status);
      return jsonResponse(
        { error: getErrorMessage(data, "Failed to fetch Onoff members") },
        response.status,
      );
    }

    const payload = data as Record<string, unknown> | null;
    const members = Array.isArray(payload?.members)
      ? (payload.members as Record<string, unknown>[]).map((member) => ({
        id: member.id,
        firstName: member.firstName ?? "",
        lastName: member.lastName ?? "",
        name: `${member.firstName ?? ""} ${member.lastName ?? ""}`.trim() || member.email || "Unknown",
        email: member.email ?? null,
        role: member.role ?? null,
        departmentIdRefs: Array.isArray(member.departmentIdRefs) ? member.departmentIdRefs : [],
        numberIdRefs: Array.isArray(member.numberIdRefs) ? member.numberIdRefs : [],
        isActive: true,
      }))
      : [];

    if (api_key && persist_credential) {
      await storeOnOffApiKey(authResult.supabase, authResult.user.id, String(api_key));
      await authResult.supabase
        .from("profiles")
        .update({ onoff_api_key: null })
        .eq("user_id", authResult.user.id);
    }

    return jsonResponse({
      success: true,
      members,
      meta: {
        total: members.length,
        nextOffset: payload?.nextOffset ?? null,
      },
    });
  } catch (error) {
    console.error("OnOff members function error:", error instanceof Error ? error.message : error);
    return jsonResponse(
      { error: error instanceof Error ? error.message : "Unknown error" },
      500,
    );
  }
});
