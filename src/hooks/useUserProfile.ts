import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";
import { DEV_ADMIN_EMAIL, DEV_ADMIN_ID, isDevAuthBypassEnabled } from "@/lib/devAuth";

export interface UserProfile {
  id: string;
  user_id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: string | null;
  onboarding_completed: boolean;
  company_name?: string;
  company_size?: string;
  created_at: string;
  updated_at: string;
}

export interface UserRole {
  role: 'admin' | 'manager' | 'user';
}

function createDevAdminProfile(): UserProfile {
  const now = new Date().toISOString();

  return {
    id: DEV_ADMIN_ID,
    user_id: DEV_ADMIN_ID,
    email: DEV_ADMIN_EMAIL,
    full_name: "Local Admin",
    avatar_url: null,
    role: "admin",
    onboarding_completed: true,
    company_name: "Stack-T Local",
    company_size: "1-10",
    created_at: now,
    updated_at: now,
  };
}

export function useUserProfile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(
    isDevAuthBypassEnabled ? createDevAdminProfile() : null,
  );
  const [roles, setRoles] = useState<UserRole[]>(
    isDevAuthBypassEnabled ? [{ role: "admin" }] : [],
  );
  const [loading, setLoading] = useState(!isDevAuthBypassEnabled);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = async () => {
    if (isDevAuthBypassEnabled) {
      setProfile(createDevAdminProfile());
      setRoles([{ role: "admin" }]);
      setLoading(false);
      return;
    }

    if (!user) {
      setProfile(null);
      setRoles([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Fetch profile
      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("id, user_id, email, full_name, avatar_url, role, onboarding_completed, company_name, company_size, created_at, updated_at")
        .eq("user_id", user.id)
        .single();

      if (profileError && profileError.code !== 'PGRST116') {
        throw profileError;
      }

      setProfile(profileData as UserProfile | null);

      // Fetch roles
      const { data: rolesData, error: rolesError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id);

      if (rolesError) {
        console.error("Error fetching roles:", rolesError);
      } else {
        setRoles((rolesData || []) as UserRole[]);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, [user?.id]);

  const completeOnboarding = async (companyName?: string, companySize?: string) => {
    if (!user) return { error: "No user authenticated" };

    if (isDevAuthBypassEnabled) {
      setProfile({
        ...createDevAdminProfile(),
        company_name: companyName || "Stack-T Local",
        company_size: companySize || "1-10",
      });
      return { error: null };
    }

    try {
      const updates: any = { onboarding_completed: true };
      if (companyName) updates.company_name = companyName;
      if (companySize) updates.company_size = companySize;

      const { error } = await supabase
        .from("profiles")
        .update(updates)
        .eq("user_id", user.id);

      if (error) {
        console.error("Error updating onboarding status:", error);
        return { error: error.message };
      }

      // If profile state exists, update it locally too
      if (profile) {
        setProfile({
          ...profile,
          onboarding_completed: true,
          company_name: companyName || profile.company_name,
          company_size: companySize || profile.company_size
        });
      } else {
        // If profile wasn't loaded, try to fetch it now to ensure state is consistent
        await fetchProfile();
      }

      return { error: null };
    } catch (err: any) {
      console.error("Unexpected error in completeOnboarding:", err);
      return { error: err.message || "An unexpected error occurred" };
    }
  };

  const hasRole = (role: 'admin' | 'manager' | 'user'): boolean => {
    return roles.some(r => r.role === role);
  };

  const isAdmin = hasRole('admin');
  const isManager = hasRole('manager');
  const canInvite = isAdmin || isManager;

  return {
    profile,
    roles,
    loading,
    error,
    fetchProfile,
    completeOnboarding,
    hasRole,
    isAdmin,
    isManager,
    canInvite,
  };
}
