import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function getSafeReturnUrl(candidate: string | null, fallback: string) {
    try {
        const fallbackUrl = new URL(fallback);
        const candidateUrl = new URL(candidate || fallback);
        const isSameOrigin = candidateUrl.origin === fallbackUrl.origin;
        const isLocalhost = ["localhost", "127.0.0.1", "::1"].includes(candidateUrl.hostname);

        if (isSameOrigin || isLocalhost) {
            return candidateUrl.toString();
        }
    } catch {
        // Fall through to the configured frontend URL.
    }

    return fallback;
}

serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    const defaultFrontendUrl = Deno.env.get("FRONTEND_URL") || "http://localhost:5173";

    try {
        const url = new URL(req.url);
        const code = url.searchParams.get("code");
        const error = url.searchParams.get("error");

        if (error) {
            console.error("Slack OAuth error:", error);
            return Response.redirect(`${defaultFrontendUrl}?error=${encodeURIComponent(error)}`, 302);
        }

        const clientId = Deno.env.get("SLACK_CLIENT_ID");
        const clientSecret = Deno.env.get("SLACK_CLIENT_SECRET");
        const supabaseUrl = Deno.env.get("SUPABASE_URL");
        const redirectUri = `${supabaseUrl}/functions/v1/slack-oauth`;

        if (!clientId || !clientSecret || !supabaseUrl) {
            console.error("Missing Slack OAuth configuration");
            return Response.redirect(`${defaultFrontendUrl}?error=missing_slack_config`, 302);
        }

        if (!code) {
            const returnUrl = getSafeReturnUrl(url.searchParams.get("return_url"), defaultFrontendUrl);
            const slackAuthUrl = new URL("https://slack.com/oauth/v2/authorize");
            slackAuthUrl.searchParams.set("client_id", clientId);
            slackAuthUrl.searchParams.set("redirect_uri", redirectUri);
            slackAuthUrl.searchParams.set("user_scope", "users:read,users:read.email,team:read");
            slackAuthUrl.searchParams.set("state", returnUrl);

            return Response.redirect(slackAuthUrl.toString(), 302);
        }

        const finalFrontendUrl = getSafeReturnUrl(url.searchParams.get("state"), defaultFrontendUrl);

        const tokenResponse = await fetch("https://slack.com/api/oauth.v2.access", {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({
                client_id: clientId,
                client_secret: clientSecret,
                code,
                redirect_uri: redirectUri,
            }).toString(),
        });

        const tokenData = await tokenResponse.json();
        if (!tokenResponse.ok || !tokenData.ok) {
            const slackError = tokenData.error || "slack_token_exchange_failed";
            console.error("Slack token exchange failed:", tokenResponse.status);
            return Response.redirect(
                `${finalFrontendUrl}?error=${encodeURIComponent(slackError)}`,
                302,
            );
        }

        const accessToken = tokenData.authed_user?.access_token || tokenData.access_token;
        if (!accessToken) {
            console.error("Slack token exchange did not return a usable access token");
            return Response.redirect(`${finalFrontendUrl}?error=missing_slack_access_token`, 302);
        }

        const redirectUrl = new URL(finalFrontendUrl);
        redirectUrl.searchParams.set("slack_token", accessToken);
        if (tokenData.team?.name) {
            redirectUrl.searchParams.set("slack_workspace_name", tokenData.team.name);
        }

        return Response.redirect(redirectUrl.toString(), 302);
    } catch (error) {
        console.error("slack-oauth error:", error instanceof Error ? error.message : error);
        return Response.redirect(`${defaultFrontendUrl}?error=server_error`, 302);
    }
});
