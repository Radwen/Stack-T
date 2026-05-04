import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface SlackUserRecord {
    id: string;
    name?: string;
    real_name?: string;
    deleted?: boolean;
    is_admin?: boolean;
    is_owner?: boolean;
    is_primary_owner?: boolean;
    is_bot?: boolean;
    is_app_user?: boolean;
    tz?: string;
    profile?: {
        email?: string;
        title?: string;
        phone?: string;
        image_72?: string;
        image_192?: string;
        real_name?: string;
        display_name?: string;
    };
}

async function requireAuthenticatedCaller(req: Request) {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
        return new Response(
            JSON.stringify({ error: "Missing authorization header" }),
            { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseKey) {
        return new Response(
            JSON.stringify({ error: "Server is missing Supabase configuration" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
    }

    const supabase = createClient(supabaseUrl, supabaseKey);
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error || !user) {
        return new Response(
            JSON.stringify({ error: "Invalid token" }),
            { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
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
        .eq("integration_id", "slack")
        .eq("credential_type", "oauth_token")
        .maybeSingle();

    if (error) {
        console.error("Slack credential lookup failed:", error.message);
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
                { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
            );
        }

        const members: SlackUserRecord[] = [];
        let cursor = "";
        let pageCount = 0;

        do {
            const slackUrl = new URL("https://slack.com/api/users.list");
            slackUrl.searchParams.set("limit", "200");
            if (cursor) {
                slackUrl.searchParams.set("cursor", cursor);
            }

            const response = await fetch(slackUrl.toString(), {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${token}`,
                    "Content-Type": "application/x-www-form-urlencoded",
                },
            });

            const data = await response.json();
            if (!response.ok || !data.ok) {
                console.error("Slack API error status:", response.status, data.error || "unknown_error");
                return new Response(
                    JSON.stringify({ error: data.error || "Failed to fetch Slack users" }),
                    { status: response.ok ? 400 : response.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
                );
            }

            members.push(...((data.members || []) as SlackUserRecord[]));
            cursor = data.response_metadata?.next_cursor || "";
            pageCount += 1;
        } while (cursor && pageCount < 50);

        const users = members.map((member) => {
            const profile = member.profile || {};
            const isOwner = Boolean(member.is_owner || member.is_primary_owner);
            const name = profile.real_name || member.real_name || profile.display_name || member.name || member.id;

            return {
                id: member.id,
                email: profile.email || null,
                name,
                avatar: profile.image_192 || profile.image_72 || undefined,
                jobTitle: profile.title || undefined,
                status: isOwner ? "owner" : member.is_admin ? "admin" : "member",
                isAdmin: Boolean(member.is_admin || isOwner),
                isActive: !member.deleted && !member.is_bot && !member.is_app_user,
                tz: member.tz || undefined,
                phone: profile.phone || undefined,
                isBot: Boolean(member.is_bot || member.is_app_user),
            };
        });

        const activeUsers = users.filter((user) => user.isActive);

        return new Response(
            JSON.stringify({
                success: true,
                users,
                meta: {
                    total: users.length,
                    active: activeUsers.length,
                    admins: users.filter((user) => user.isAdmin && user.isActive).length,
                    pages: pageCount,
                    truncated: Boolean(cursor),
                },
            }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
    } catch (error) {
        console.error("list-slack-users error:", error instanceof Error ? error.message : error);
        return new Response(
            JSON.stringify({ error: "Failed to fetch Slack users" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
    }
});
