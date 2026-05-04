import { useEffect, useState, createContext, useContext } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { createDevAdminSession, createDevAdminUser, isDevAuthBypassEnabled } from "@/lib/devAuth";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signUp: (email: string, password: string, fullName: string) => Promise<{ data?: { user: User | null; session: Session | null }; error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const devUser = isDevAuthBypassEnabled ? createDevAdminUser() : null;
  const [user, setUser] = useState<User | null>(devUser);
  const [session, setSession] = useState<Session | null>(
    devUser ? createDevAdminSession(devUser) : null,
  );
  const [loading, setLoading] = useState(!isDevAuthBypassEnabled);

  useEffect(() => {
    if (isDevAuthBypassEnabled) {
      setLoading(false);
      return;
    }

    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        setLoading(false);
      }
    );

    // THEN get initial session
    supabase.auth.getSession()
      .then(({ data: { session } }) => {
        setSession(session);
        setUser(session?.user ?? null);
      })
      .catch((err) => {
        console.error("Error getting initial session:", err);
      })
      .finally(() => {
        setLoading(false);
      });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (email: string, password: string, fullName: string) => {
    if (isDevAuthBypassEnabled) {
      const nextUser = createDevAdminUser();
      const nextSession = createDevAdminSession(nextUser);
      setUser(nextUser);
      setSession(nextSession);
      return { data: { user: nextUser, session: nextSession }, error: null };
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: {
          full_name: fullName,
        },
      },
    });
    return { data, error: error as Error | null };
  };

  const signIn = async (email: string, password: string) => {
    if (isDevAuthBypassEnabled) {
      const nextUser = createDevAdminUser();
      const nextSession = createDevAdminSession(nextUser);
      setUser(nextUser);
      setSession(nextSession);
      return { error: null };
    }

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { error: error as Error | null };
  };

  const signOut = async () => {
    if (isDevAuthBypassEnabled) {
      const nextUser = createDevAdminUser();
      setUser(nextUser);
      setSession(createDevAdminSession(nextUser));
      return;
    }

    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signUp, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
