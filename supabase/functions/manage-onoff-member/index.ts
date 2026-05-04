import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ONOFF_API_BASE_URL = "https://public-apigateway.onoffapp.net/api/v1";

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

async function deleteStoredOnOffApiKey(
  supabase: ReturnType<typeof createClient>,
  userId: string,
) {
  const { error } = await supabase
    .from("integration_credentials")
    .delete()
    .eq("user_id", userId)
    .eq("integration_id", "onoff")
    .eq("credential_type", "api_key");

  if (error) {
    console.error("OnOff credential delete failed:", error.message);
    throw new Error("Unable to remove OnOff credential");
  }

  await supabase
    .from("profiles")
    .update({ onoff_api_key: null })
    .eq("user_id", userId);
}

async function parseResponse(response: Response) {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function getErrorMessage(payload: unknown, fallback: string) {
  if (typeof payload === "string" && payload.trim()) {
    return payload;
  }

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

    const { action, api_key, memberId, status, offset, limit } = await req.json();

    if (action === "disconnect") {
      await deleteStoredOnOffApiKey(authResult.supabase, authResult.user.id);
      return jsonResponse({ success: true });
    }

    const apiKey = api_key || await getStoredOnOffApiKey(authResult.supabase, authResult.user.id);

    if (!apiKey) {
      return jsonResponse({ error: "Missing api_key" }, 400);
    }

    if (action === "list_numbers") {
      const url = new URL(`${ONOFF_API_BASE_URL}/numbers`);
      url.searchParams.set("status", status || "used");

      if (memberId) {
        url.searchParams.set("memberId", String(memberId));
      }
      if (offset) {
        url.searchParams.set("offset", String(offset));
      }
      if (limit) {
        url.searchParams.set("limit", String(limit));
      }

      const response = await fetch(url.toString(), {
        method: "GET",
        headers: {
          Accept: "application/json",
          "X-API-Key": apiKey,
        },
      });

      const payload = await parseResponse(response);

      if (!response.ok) {
        console.error("OnOff numbers API error status:", response.status);
        return jsonResponse(
          { error: getErrorMessage(payload, "Failed to fetch Onoff numbers") },
          response.status,
        );
      }

      const numbers = Array.isArray((payload as Record<string, unknown> | null)?.numbers)
        ? ((payload as Record<string, unknown>).numbers as Record<string, unknown>[])
          .map((number) => ({
            id: String(number.id ?? ""),
            phoneNumber: String(number.phoneNumber ?? number.phonenumber ?? number.id ?? ""),
            countryCode: typeof number.countryCode === "string" ? number.countryCode : null,
            memberIdRef: typeof number.memberIdRef === "string"
              ? number.memberIdRef
              : typeof number.userIdRef === "string"
                ? number.userIdRef
                : null,
            expirationDate: typeof number.expirationDate === "string" ? number.expirationDate : null,
            createdAt: typeof number.createdAt === "string" ? number.createdAt : null,
            isLandline: typeof number.isLandline === "boolean" ? number.isLandline : null,
          }))
        : [];

      return jsonResponse({
        success: true,
        numbers,
        meta: {
          total: numbers.length,
          nextOffset: (payload as Record<string, unknown> | null)?.nextOffset ?? null,
        },
      });
    }

    if (action === "delete_member") {
      if (!memberId) {
        return jsonResponse({ error: "Missing memberId" }, 400);
      }

      const response = await fetch(`${ONOFF_API_BASE_URL}/members/${memberId}`, {
        method: "DELETE",
        headers: {
          Accept: "application/json",
          "X-API-Key": apiKey,
        },
      });

      const payload = await parseResponse(response);

      if (!response.ok) {
        console.error("OnOff member delete API error status:", response.status);
        return jsonResponse(
          {
            error: getErrorMessage(
              payload,
              response.status === 409
                ? "OnOff refuses to delete this member while a number is still assigned to it"
                : "Failed to delete Onoff member",
            ),
          },
          response.status,
        );
      }

      return jsonResponse({
        success: true,
        message: "Member deleted successfully",
      });
    }

    return jsonResponse({ error: "Invalid action" }, 400);
  } catch (error) {
    console.error("OnOff member function error:", error instanceof Error ? error.message : error);
    return jsonResponse({
      error: error instanceof Error ? error.message : "Unknown error",
    }, 500);
  }
});
