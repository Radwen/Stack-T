import type { Session, User } from "@supabase/supabase-js";

export const isDevAuthBypassEnabled =
  import.meta.env.DEV && import.meta.env.VITE_DEV_AUTH_BYPASS === "true";

export const DEV_ADMIN_ID = "00000000-0000-4000-8000-000000000001";
export const DEV_ADMIN_EMAIL = import.meta.env.VITE_DEV_ADMIN_EMAIL || "admin@stack-t.local";

export function createDevAdminUser(): User {
  const now = new Date().toISOString();

  return {
    id: DEV_ADMIN_ID,
    aud: "authenticated",
    role: "authenticated",
    email: DEV_ADMIN_EMAIL,
    email_confirmed_at: now,
    phone: "",
    confirmed_at: now,
    last_sign_in_at: now,
    app_metadata: {
      provider: "dev",
      providers: ["dev"],
    },
    user_metadata: {
      full_name: "Local Admin",
    },
    identities: [],
    created_at: now,
    updated_at: now,
    is_anonymous: false,
  } as User;
}

export function createDevAdminSession(user = createDevAdminUser()): Session {
  return {
    access_token: "dev-auth-bypass-token",
    token_type: "bearer",
    expires_in: 60 * 60 * 24 * 365,
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365,
    refresh_token: "dev-auth-bypass-refresh-token",
    user,
  } as Session;
}
