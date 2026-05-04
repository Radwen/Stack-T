import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface HubSpotUserRecord {
    id: string;
    email: string;
    firstName?: string;
    lastName?: string;
    roleId?: string;
    archived?: boolean;
}

async function requireAuthenticatedCaller(req: Request) {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
        return new Response(
            JSON.stringify({ error: "Missing authorization header" }),
            { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseKey) {
        return new Response(
            JSON.stringify({ error: "Server is missing Supabase configuration" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }

    const supabase = createClient(supabaseUrl, supabaseKey);
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);

    if (userError || !user) {
        return new Response(
            JSON.stringify({ error: "Invalid token" }),
            { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }

    return { supabase, user };
}

async function getStoredOAuthToken(
    supabase: ReturnType<typeof createClient>,
    userId: string,
) {
    const { data, error } = await supabase
        .from("integration_credentials")
        .select("secret_value")
        .eq("user_id", userId)
        .eq("integration_id", "hubspot")
        .eq("credential_type", "oauth_token")
        .maybeSingle();

    if (error) {
        console.error("HubSpot credential lookup failed:", error.message);
        return null;
    }

    return typeof data?.secret_value === "string" ? data.secret_value : null;
}

serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    try {
        const authResult = await requireAuthenticatedCaller(req);
        if (authResult instanceof Response) {
            return authResult;
        }

        const { provider_token } = await req.json();
        const token = provider_token || await getStoredOAuthToken(authResult.supabase, authResult.user.id);

        if (!token) {
            return new Response(
                JSON.stringify({ error: "Missing provider_token" }),
                { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        const users: HubSpotUserRecord[] = [];
        let after: string | undefined;
        let pageCount = 0;

        do {
            const hubspotUrl = new URL("https://api.hubapi.com/settings/users/2026-03");
            hubspotUrl.searchParams.set("limit", "100");
            if (after) {
                hubspotUrl.searchParams.set("after", after);
            }

            const response = await fetch(hubspotUrl.toString(), {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
            });

            const data = await response.json();

            if (!response.ok) {
                console.error("HubSpot API error status:", response.status);
                return new Response(
                    JSON.stringify({ error: data.message || "Failed to fetch HubSpot users" }),
                    { status: response.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
                );
            }

            users.push(...((data.results || []) as HubSpotUserRecord[]));
            after = data.paging?.next?.after;
            pageCount += 1;
        } while (after && pageCount < 50);

        // HubSpot user object includes account user fields such as id, email, roleId,
        // primaryTeamId, firstName, lastName, and an archived flag on older responses.
        const mappedUsers = users.map((u) => ({
            id: u.id,
            name: `${u.firstName || ""} ${u.lastName || ""}`.trim() || u.email,
            email: u.email,
            avatar: undefined, // HubSpot API doesn't provide avatar URLs in this endpoint
            roleId: u.roleId || "unknown",
            isActive: !u.archived, // archived = false means active
        }));

        return new Response(
            JSON.stringify({
                success: true,
                users: mappedUsers,
                meta: {
                    total: mappedUsers.length,
                    pages: pageCount,
                    truncated: Boolean(after),
                }
            }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );

    } catch (error) {
        console.error("list-hubspot-users error:", error instanceof Error ? error.message : error);
        return new Response(
            JSON.stringify({ error: "Failed to fetch HubSpot users" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }
});
