import { useCallback, useEffect, useState } from "react";
import { AccessRequest } from "@/components/requests/RequestItem";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { isDevAuthBypassEnabled } from "@/lib/devAuth";
import { useAuth } from "./useAuth";

type AccessRequestStatus = AccessRequest["status"];
type LifecycleRequestInsert = Database["public"]["Tables"]["lifecycle_requests"]["Insert"];
type LifecycleToolInsert = Database["public"]["Tables"]["lifecycle_request_tools"]["Insert"];
type LifecycleEventInsert = Database["public"]["Tables"]["lifecycle_events"]["Insert"];

interface AccessRequestRow {
  id: string;
  decision_note: string | null;
  lifecycle_request_id: string | null;
  user_id: string;
  tool_id: string | null;
  tool_name: string | null;
  tool_category: string | null;
  status: string | null;
  requested_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
  reviewer_id: string | null;
  notes: string | null;
  tools?: {
    name: string;
    category: string;
    logo_url: string | null;
  } | null;
}

function formatRequestedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Date inconnue";
  }

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function toRequestItem(row: AccessRequestRow, profileByUserId: Record<string, { full_name: string | null; email: string; avatar_url: string | null }>): AccessRequest {
  const profile = profileByUserId[row.user_id];
  const reviewerProfile = row.reviewer_id ? profileByUserId[row.reviewer_id] : null;
  const userEmail = profile?.email ?? "email inconnu";

  return {
    id: row.id,
    userName: profile?.full_name || userEmail,
    userEmail,
    userAvatar: profile?.avatar_url ?? undefined,
    toolName: row.tools?.name ?? row.tool_name ?? "Outil inconnu",
    toolIcon: row.tools?.name ?? row.tool_name ?? "tool",
    status: row.status === "approved" || row.status === "rejected" ? row.status : "pending",
    requestedAt: formatRequestedAt(row.requested_at),
    team: row.notes || row.tools?.category || row.tool_category || "Aucune note",
    decisionNote: row.decision_note,
    lifecycleRequestId: row.lifecycle_request_id,
    reviewerId: row.reviewer_id,
    reviewerName: reviewerProfile?.full_name ?? null,
    reviewerEmail: reviewerProfile?.email ?? null,
  };
}

function splitName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? "",
    lastName: parts.slice(1).join(" "),
  };
}

async function createLifecycleFollowUp(requestId: string, actorId: string) {
  const { data: request, error: requestError } = await supabase
    .from("access_requests")
    .select("id, user_id, tool_id, tool_name, tool_category, notes, tools(name, category)")
    .eq("id", requestId)
    .single();

  if (requestError) {
    throw requestError;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, email")
    .eq("user_id", request.user_id)
    .maybeSingle();

  const targetName = profile?.full_name || profile?.email || "Utilisateur";
  const { firstName, lastName } = splitName(targetName);
  const targetEmail = profile?.email ?? null;
  const toolName = request.tools?.name ?? request.tool_name ?? "Outil demande";
  const toolCategory = request.tools?.category ?? request.tool_category ?? "Manual";

  const lifecyclePayload: LifecycleRequestInsert = {
    created_by: actorId,
    mode: "onboarding",
    target_first_name: firstName || null,
    target_last_name: lastName || null,
    target_work_email: targetEmail,
    target_personal_email: null,
    target_role: null,
    team_id: null,
    effective_date: null,
    status: "prepared",
    selected_tool_count: 1,
    executable_tool_count: 0,
    manual_tool_count: 1,
    metadata: {
      source: "access_request_approval",
      access_request_id: request.id,
      requested_tool_id: request.tool_id,
    },
  };

  const { data: lifecycleRequest, error: lifecycleError } = await supabase
    .from("lifecycle_requests")
    .insert(lifecyclePayload)
    .select("id")
    .single();

  if (lifecycleError) {
    throw lifecycleError;
  }

  const fallbackIntegrationId = toolName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "manual";
  const toolPayload: LifecycleToolInsert = {
    lifecycle_request_id: lifecycleRequest.id,
    integration_id: request.tool_id ?? fallbackIntegrationId,
    integration_name: toolName,
    capability_key: "createUser",
    capability_status: "partial",
    action_label: "Manual access provisioning",
    is_executable: false,
    execution_status: "manual_required",
    execution_detail: "Access request approved. Create or assign this user manually, or run a supported lifecycle connector later.",
    metadata: {
      source: "access_request_approval",
      access_request_id: request.id,
      category: toolCategory,
    },
  };

  const { data: lifecycleTool, error: toolError } = await supabase
    .from("lifecycle_request_tools")
    .insert(toolPayload)
    .select("id")
    .single();

  if (toolError) {
    throw toolError;
  }

  const events: LifecycleEventInsert[] = [
    {
      lifecycle_request_id: lifecycleRequest.id,
      actor_id: actorId,
      event_type: "access_request_approved",
      status: "success",
      message: `Access request approved for ${toolName}.`,
      metadata: { access_request_id: request.id },
    },
    {
      lifecycle_request_id: lifecycleRequest.id,
      lifecycle_request_tool_id: lifecycleTool.id,
      actor_id: actorId,
      event_type: "manual_follow_up_created",
      status: "warning",
      message: `${toolName} requires manual provisioning follow-up.`,
      metadata: { access_request_id: request.id },
    },
  ];

  const { error: eventsError } = await supabase
    .from("lifecycle_events")
    .insert(events);

  if (eventsError) {
    throw eventsError;
  }

  return lifecycleRequest.id;
}

export function useAccessRequests() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [isLoading, setIsLoading] = useState(!isDevAuthBypassEnabled);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAccessRequests = useCallback(async () => {
    if (!user) {
      setRequests([]);
      setIsLoading(false);
      return;
    }

    if (isDevAuthBypassEnabled) {
      setRequests([]);
      setError("Connect Supabase Auth to load access requests from the database.");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const { data, error: requestsError } = await supabase
        .from("access_requests")
        .select("id, decision_note, lifecycle_request_id, user_id, reviewer_id, tool_id, tool_name, tool_category, status, requested_at, resolved_at, resolved_by, notes, tools(name, category, logo_url)")
        .order("requested_at", { ascending: false });

      if (requestsError) {
        throw requestsError;
      }

      const rows = (data ?? []) as AccessRequestRow[];
      const userIds = [...new Set(rows.flatMap((row) => [row.user_id, row.reviewer_id].filter(Boolean) as string[]))];
      let profileByUserId: Record<string, { full_name: string | null; email: string; avatar_url: string | null }> = {};

      if (userIds.length > 0) {
        const { data: profilesData } = await supabase
          .from("profiles")
          .select("user_id, full_name, email, avatar_url")
          .in("user_id", userIds);

        profileByUserId = (profilesData ?? []).reduce((acc, profile) => {
          acc[profile.user_id] = {
            full_name: profile.full_name,
            email: profile.email,
            avatar_url: profile.avatar_url,
          };
          return acc;
        }, {} as typeof profileByUserId);
      }

      setRequests(rows.map((row) => toRequestItem(row, profileByUserId)));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to load access requests";
      setError(message);
      setRequests([]);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  const assignRequestToMe = useCallback(async (requestId: string) => {
    if (!user) {
      return { success: false as const, error: "Not authenticated" };
    }

    if (isDevAuthBypassEnabled) {
      return {
        success: false as const,
        error: "Connect Supabase Auth before assigning access requests.",
      };
    }

    setIsUpdating(true);
    setError(null);

    try {
      const { error: updateError } = await supabase
        .from("access_requests")
        .update({ reviewer_id: user.id })
        .eq("id", requestId);

      if (updateError) {
        throw updateError;
      }

      const currentUserName = typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name
        : null;
      setRequests((current) => current.map((request) => (
        request.id === requestId
          ? {
            ...request,
            reviewerId: user.id,
            reviewerName: currentUserName,
            reviewerEmail: user.email ?? null,
          }
          : request
      )));

      return { success: true as const };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to assign access request";
      setError(message);
      return { success: false as const, error: message };
    } finally {
      setIsUpdating(false);
    }
  }, [user]);

  useEffect(() => {
    void fetchAccessRequests();
  }, [fetchAccessRequests]);

  const updateRequestStatus = useCallback(async (
    requestId: string,
    status: Exclude<AccessRequestStatus, "pending">,
    decisionNote?: string,
  ) => {
    if (!user) {
      return { success: false as const, error: "Not authenticated" };
    }

    if (isDevAuthBypassEnabled) {
      return {
        success: false as const,
        error: "Connect Supabase Auth before approving or rejecting access requests.",
      };
    }

    setIsUpdating(true);
    setError(null);

    try {
      let lifecycleRequestId: string | null = null;

      if (status === "approved") {
        lifecycleRequestId = await createLifecycleFollowUp(requestId, user.id);
      }

      const { error: updateError } = await supabase
        .from("access_requests")
        .update({
          status,
          decision_note: decisionNote?.trim() || null,
          resolved_at: new Date().toISOString(),
          resolved_by: user.id,
          reviewer_id: user.id,
          lifecycle_request_id: lifecycleRequestId,
        })
        .eq("id", requestId);

      if (updateError) {
        throw updateError;
      }

      setRequests((current) => current.map((request) => (
        request.id === requestId
          ? {
            ...request,
            status,
            lifecycleRequestId,
            decisionNote: decisionNote?.trim() || null,
            reviewerId: request.reviewerId ?? user.id,
            reviewerName: request.reviewerName ?? (typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null),
            reviewerEmail: request.reviewerEmail ?? user.email ?? null,
          }
          : request
      )));

      return { success: true as const };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to update access request";
      setError(message);
      return { success: false as const, error: message };
    } finally {
      setIsUpdating(false);
    }
  }, [user]);

  return {
    requests,
    isLoading,
    isUpdating,
    error,
    currentUserId: user?.id ?? null,
    refetch: fetchAccessRequests,
    assignRequestToMe,
    approveRequest: (requestId: string, decisionNote?: string) => updateRequestStatus(requestId, "approved", decisionNote),
    rejectRequest: (requestId: string, decisionNote?: string) => updateRequestStatus(requestId, "rejected", decisionNote),
  };
}
