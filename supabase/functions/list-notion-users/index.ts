import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface NotionUserRecord {
    id: string;
    name?: string | null;
    avatar_url?: string | null;
    type?: "person" | "bot" | string;
    person?: {
        email?: string | null;
    };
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
        .eq("integration_id", "notion")
        .eq("credential_type", "oauth_token")
        .maybeSingle();

    if (error) {
        console.error("Notion credential lookup failed:", error.message);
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

        const notionUsers: NotionUserRecord[] = [];
        let startCursor: string | null = null;
        let hasMore = false;
        let pageCount = 0;

        do {
            const notionUrl = new URL("https://api.notion.com/v1/users");
            notionUrl.searchParams.set("page_size", "100");
            if (startCursor) {
                notionUrl.searchParams.set("start_cursor", startCursor);
            }

            const response = await fetch(notionUrl.toString(), {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${token}`,
                    "Notion-Version": "2026-03-11",
                },
            });

            const data = await response.json();

            if (!response.ok) {
                console.error("Notion API error status:", response.status);
                return new Response(
                    JSON.stringify({ error: data.message || "Failed to fetch Notion users" }),
                    { status: response.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
                );
            }

            notionUsers.push(...((data.results || []) as NotionUserRecord[]));
            hasMore = Boolean(data.has_more);
            startCursor = data.next_cursor ?? null;
            pageCount += 1;
        } while (hasMore && startCursor && pageCount < 50);

        // Notion user object: { object, id, type, name, avatar_url, person: { email } }
        // Guests are not included by the list endpoint; bots are returned as type=bot.
        const users = notionUsers.map((u) => ({
            id: u.id,
            name: u.name || "Unknown",
            email: u.person?.email || null, // Bots don't have emails usually
            avatar: u.avatar_url,
            type: u.type, // 'person' or 'bot'
            isAdmin: false, // Notion API doesn't easily expose role in this endpoint
            isActive: true, // If they are in the list, they have access
        }));

        // Filter out bots if needed, or keep them marked as bots
        // For now we return everything but maybe flag them

        return new Response(
            JSON.stringify({
                success: true,
                users: users,
                meta: {
                    total: users.length,
                    pages: pageCount,
                    truncated: hasMore,
                }
            }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );

    } catch (error) {
        console.error("list-notion-users error:", error instanceof Error ? error.message : error);
        return new Response(
            JSON.stringify({ error: "Failed to fetch Notion users" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }
});
