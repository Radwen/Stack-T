import { useCallback, useEffect, useMemo, useState } from "react";
import { IntegrationCatalogItem } from "@/config/integrationCatalog";
import { useAuth } from "@/hooks/useAuth";
import { HAS_SUPABASE_CONFIG, supabase } from "@/integrations/supabase/client";
import { Database } from "@/integrations/supabase/types";

type IntegrationRequestInsert = Database["public"]["Tables"]["integration_requests"]["Insert"];
type IntegrationRequestRow = Database["public"]["Tables"]["integration_requests"]["Row"];

interface RequestIntegrationInput {
  integration: IntegrationCatalogItem;
  notes?: string | null;
}

interface RequestIntegrationResult {
  success: boolean;
  error?: string;
}

function getRequestedCapabilities(integration: IntegrationCatalogItem) {
  return integration.capabilities.map((capability) => `${capability.id}:${capability.status}`);
}

export function useIntegrationRequests() {
  const { user, session } = useAuth();
  const [requests, setRequests] = useState<IntegrationRequestRow[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canUseSupabase = Boolean(
    HAS_SUPABASE_CONFIG
    && user
    && session?.access_token
    && !session.access_token.startsWith("dev-token"),
  );

  const fetchIntegrationRequests = useCallback(async () => {
    if (!user || !canUseSupabase) {
      setRequests([]);
      setError(
        HAS_SUPABASE_CONFIG
          ? "Connect Supabase Auth to load integration roadmap requests."
          : "Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to load integration roadmap requests.",
      );
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const { data, error } = await supabase
        .from("integration_requests")
        .select("id, user_id, integration_id, integration_name, category, priority, connection, requested_capabilities, status, notes, request_count, last_requested_at, created_at, updated_at")
        .eq("user_id", user.id)
        .order("last_requested_at", { ascending: false });

      if (error) {
        throw error;
      }

      setRequests(data ?? []);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to load integration requests";
      setError(message);
      console.error("Unable to load integration requests:", err);
      setRequests([]);
    } finally {
      setIsLoading(false);
    }
  }, [canUseSupabase, user]);

  useEffect(() => {
    void fetchIntegrationRequests();
  }, [fetchIntegrationRequests]);

  const requestedIntegrationIds = useMemo(
    () => new Set(requests.map((request) => request.integration_id)),
    [requests],
  );

  const requestIntegration = async ({
    integration,
    notes,
  }: RequestIntegrationInput): Promise<RequestIntegrationResult> => {
    if (!user || !canUseSupabase) {
      return {
        success: false,
        error: HAS_SUPABASE_CONFIG
          ? "Connect Supabase Auth before saving integration demand."
          : "Configure Supabase environment variables before saving integration demand.",
      };
    }

    setIsSubmitting(true);

    try {
      const now = new Date().toISOString();
      const cleanNotes = notes?.trim() || null;

      const { data: existingRequest, error: lookupError } = await supabase
        .from("integration_requests")
        .select("id, request_count")
        .eq("user_id", user.id)
        .eq("integration_id", integration.id)
        .maybeSingle();

      if (lookupError) {
        throw lookupError;
      }

      if (existingRequest) {
        const { error: updateError } = await supabase
          .from("integration_requests")
          .update({
            category: integration.category,
            connection: integration.connection,
            integration_name: integration.name,
            last_requested_at: now,
            notes: cleanNotes,
            priority: integration.priority,
            request_count: existingRequest.request_count + 1,
            requested_capabilities: getRequestedCapabilities(integration),
            status: "requested",
          })
          .eq("id", existingRequest.id);

        if (updateError) {
          throw updateError;
        }

        await fetchIntegrationRequests();
        return { success: true };
      }

      const payload: IntegrationRequestInsert = {
        user_id: user.id,
        integration_id: integration.id,
        integration_name: integration.name,
        category: integration.category,
        connection: integration.connection,
        priority: integration.priority,
        requested_capabilities: getRequestedCapabilities(integration),
        notes: cleanNotes,
        status: "requested",
        last_requested_at: now,
      };

      const { error: insertError } = await supabase
        .from("integration_requests")
        .insert(payload);

      if (insertError) {
        throw insertError;
      }

      await fetchIntegrationRequests();
      return { success: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to save integration request";
      return { success: false, error: message };
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    fetchIntegrationRequests,
    error,
    isSubmitting,
    isLoading,
    requestIntegration,
    requestedIntegrationIds,
    requests,
  };
}
