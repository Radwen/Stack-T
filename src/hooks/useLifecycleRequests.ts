import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import { isDevAuthBypassEnabled } from "@/lib/devAuth";
import {
  buildLifecycleExecutionRequest,
  getLifecycleProviderTokenStorageKey,
} from "@/lib/lifecycleExecution";
import { useAuth } from "./useAuth";

type LifecycleRequestInsert = Database["public"]["Tables"]["lifecycle_requests"]["Insert"];
type LifecycleToolInsert = Database["public"]["Tables"]["lifecycle_request_tools"]["Insert"];
type LifecycleEventInsert = Database["public"]["Tables"]["lifecycle_events"]["Insert"];

export type LifecycleMode = "onboarding" | "offboarding";
export type LifecycleCapabilityStatus = "live" | "partial" | "planned" | "unavailable";
export type LifecycleRunStatus = "prepared" | "running" | "completed" | "failed" | "blocked" | "cancelled";
export type LifecycleExecutionStatus =
  | "prepared"
  | "manual_required"
  | "running"
  | "succeeded"
  | "failed"
  | "blocked"
  | "skipped";

export interface LifecycleEmployeeDraft {
  firstName: string;
  lastName: string;
  personalEmail: string;
  workEmail: string;
  role: string;
  teamId: string;
  effectiveDate: string;
}

export interface LifecycleToolDraft {
  integrationId: string;
  integrationName: string;
  capabilityKey: string;
  capabilityStatus: LifecycleCapabilityStatus;
  actionLabel: string;
  isExecutable: boolean;
  executionDetail: string;
  metadata?: Record<string, Json>;
}

export interface PreparedLifecycleTool extends LifecycleToolDraft {
  id: string;
  executionStatus: LifecycleExecutionStatus;
}

export interface PreparedLifecycleEvent {
  id: string;
  lifecycleRequestToolId: string | null;
  eventType: string;
  status: "info" | "success" | "warning" | "error";
  message: string;
  createdAt: string;
}

export interface PreparedLifecycleRun {
  id: string;
  mode: LifecycleMode;
  targetName: string;
  targetEmail: string;
  targetFirstName: string;
  targetLastName: string;
  targetPersonalEmail: string;
  targetWorkEmail: string;
  status: LifecycleRunStatus;
  selectedToolCount: number;
  executableToolCount: number;
  manualToolCount: number;
  createdAt: string;
  tools: PreparedLifecycleTool[];
  events: PreparedLifecycleEvent[];
}

interface PrepareLifecycleRequestInput {
  mode: LifecycleMode;
  employee: LifecycleEmployeeDraft;
  tools: LifecycleToolDraft[];
}

interface ExecuteLifecycleRunOptions {
  run: PreparedLifecycleRun;
}

interface UpdateLifecycleToolStatusInput {
  run: PreparedLifecycleRun;
  toolId: string;
  status: Extract<LifecycleExecutionStatus, "succeeded" | "failed" | "skipped" | "manual_required">;
  detail?: string;
}

interface RetryLifecycleToolInput {
  run: PreparedLifecycleRun;
  toolId: string;
  detail?: string;
}

interface ToolExecutionOutcome {
  event: PreparedLifecycleEvent;
  tool: PreparedLifecycleTool;
}

interface RemoteLifecycleTool {
  id: string;
  integration_id: string;
  integration_name: string;
  capability_key: string;
  capability_status: string;
  action_label: string;
  is_executable: boolean;
  execution_status: string;
  execution_detail: string | null;
  metadata: Json;
}

interface RemoteLifecycleEvent {
  id: string;
  lifecycle_request_tool_id: string | null;
  event_type: string;
  status: string;
  message: string;
  created_at: string;
}

interface RemoteLifecycleRun {
  id: string;
  mode: string;
  target_first_name: string | null;
  target_last_name: string | null;
  target_personal_email: string | null;
  target_work_email: string | null;
  status: string;
  selected_tool_count: number;
  executable_tool_count: number;
  manual_tool_count: number;
  created_at: string;
  lifecycle_request_tools?: RemoteLifecycleTool[];
  lifecycle_events?: RemoteLifecycleEvent[];
}

const LOCAL_STORAGE_KEY = "stack-t:lifecycle-runs";

function toTargetName(employee: LifecycleEmployeeDraft) {
  return [employee.firstName, employee.lastName].filter(Boolean).join(" ") || "Collaborateur sans nom";
}

function toTargetEmail(employee: LifecycleEmployeeDraft) {
  return employee.workEmail || employee.personalEmail || "Email manquant";
}

function readLocalRuns(): PreparedLifecycleRun[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PreparedLifecycleRun[]) : [];
  } catch {
    return [];
  }
}

function writeLocalRun(run: PreparedLifecycleRun) {
  const current = readLocalRuns();
  const nextRuns = [run, ...current.filter((currentRun) => currentRun.id !== run.id)].slice(0, 25);
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextRuns));
  return nextRuns;
}

function toRunStatus(tools: PreparedLifecycleTool[]): LifecycleRunStatus {
  const actionableTools = tools.filter((tool) => tool.executionStatus !== "manual_required" && tool.executionStatus !== "skipped");

  if (actionableTools.some((tool) => tool.executionStatus === "running")) {
    return "running";
  }

  if (actionableTools.length === 0) {
    return "blocked";
  }

  if (actionableTools.some((tool) => tool.executionStatus === "failed")) {
    return "failed";
  }

  if (actionableTools.every((tool) => tool.executionStatus === "blocked")) {
    return "blocked";
  }

  if (actionableTools.every((tool) => tool.executionStatus === "succeeded")) {
    return "completed";
  }

  return "blocked";
}

function toStatusChangedEvent(tool: PreparedLifecycleTool, status: UpdateLifecycleToolStatusInput["status"], detail?: string) {
  const statusCopy: Record<UpdateLifecycleToolStatusInput["status"], string> = {
    succeeded: "termine manuellement",
    failed: "marque en echec",
    skipped: "ignore",
    manual_required: "remis en suivi manuel",
  };
  const eventStatus: PreparedLifecycleEvent["status"] =
    status === "succeeded" ? "success" : status === "failed" ? "error" : "warning";
  const suffix = detail ? `: ${detail}` : ".";

  return createLifecycleEvent(
    tool.id,
    "status_changed",
    eventStatus,
    `${tool.integrationName} ${statusCopy[status]}${suffix}`,
  );
}

function createLifecycleEvent(
  lifecycleRequestToolId: string | null,
  eventType: PreparedLifecycleEvent["eventType"],
  status: PreparedLifecycleEvent["status"],
  message: string,
): PreparedLifecycleEvent {
  return {
    id: `local-${crypto.randomUUID()}`,
    lifecycleRequestToolId,
    eventType,
    status,
    message,
    createdAt: new Date().toISOString(),
  };
}

function buildLocalRun(input: PrepareLifecycleRequestInput): PreparedLifecycleRun {
  const now = new Date().toISOString();
  const requestId = crypto.randomUUID();
  const tools = input.tools.map((tool) => ({
    ...tool,
    id: crypto.randomUUID(),
    executionStatus: (tool.isExecutable ? "prepared" : "manual_required") as LifecycleExecutionStatus,
  }));
  const events: PreparedLifecycleEvent[] = [
    {
      id: crypto.randomUUID(),
      lifecycleRequestToolId: null,
      eventType: "request_prepared",
      status: "info",
      message: `${input.mode === "onboarding" ? "Onboarding" : "Offboarding"} prepare pour ${toTargetEmail(input.employee)}.`,
      createdAt: now,
    },
    ...tools.map((tool) => ({
      id: crypto.randomUUID(),
      lifecycleRequestToolId: tool.id,
      eventType: tool.isExecutable ? "tool_prepared" : "manual_required",
      status: tool.isExecutable ? ("success" as const) : ("warning" as const),
      message: tool.isExecutable
        ? `${tool.integrationName} est pret pour execution.`
        : `${tool.integrationName} demande un suivi manuel pour le moment.`,
      createdAt: now,
    })),
  ];

  return {
    id: requestId,
    mode: input.mode,
    targetName: toTargetName(input.employee),
    targetEmail: toTargetEmail(input.employee),
    targetFirstName: input.employee.firstName,
    targetLastName: input.employee.lastName,
    targetPersonalEmail: input.employee.personalEmail,
    targetWorkEmail: input.employee.workEmail,
    status: "prepared",
    selectedToolCount: tools.length,
    executableToolCount: tools.filter((tool) => tool.isExecutable).length,
    manualToolCount: tools.filter((tool) => !tool.isExecutable).length,
    createdAt: now,
    tools,
    events,
  };
}

function mapRemoteRun(run: RemoteLifecycleRun): PreparedLifecycleRun {
  const targetFirstName = run.target_first_name ?? "";
  const targetLastName = run.target_last_name ?? "";
  const targetPersonalEmail = run.target_personal_email ?? "";
  const targetWorkEmail = run.target_work_email ?? "";

  return {
    id: run.id,
    mode: run.mode as LifecycleMode,
    targetName: [targetFirstName, targetLastName].filter(Boolean).join(" ") || targetWorkEmail || targetPersonalEmail || "Collaborateur",
    targetEmail: targetWorkEmail || targetPersonalEmail || "Email manquant",
    targetFirstName,
    targetLastName,
    targetPersonalEmail,
    targetWorkEmail,
    status: run.status as LifecycleRunStatus,
    selectedToolCount: run.selected_tool_count,
    executableToolCount: run.executable_tool_count,
    manualToolCount: run.manual_tool_count,
    createdAt: run.created_at,
    tools: (run.lifecycle_request_tools ?? []).map((tool) => ({
      id: tool.id,
      integrationId: tool.integration_id,
      integrationName: tool.integration_name,
      capabilityKey: tool.capability_key,
      capabilityStatus: tool.capability_status as LifecycleCapabilityStatus,
      actionLabel: tool.action_label,
      isExecutable: tool.is_executable,
      executionDetail: tool.execution_detail ?? "",
      executionStatus: tool.execution_status as LifecycleExecutionStatus,
      metadata: (tool.metadata as Record<string, Json>) ?? {},
    })),
    events: (run.lifecycle_events ?? []).map((event) => ({
      id: event.id,
      lifecycleRequestToolId: event.lifecycle_request_tool_id,
      eventType: event.event_type,
      status: event.status as PreparedLifecycleEvent["status"],
      message: event.message,
      createdAt: event.created_at,
    })),
  };
}

function replacePersistedEvents(
  run: PreparedLifecycleRun,
  localEvents: PreparedLifecycleEvent[],
  insertedEvents: RemoteLifecycleEvent[],
) {
  if (localEvents.length === 0 || insertedEvents.length === 0) {
    return run;
  }

  const insertedByLocalId = new Map(
    localEvents.map((event, index) => {
      const inserted = insertedEvents[index];
      return [
        event.id,
        inserted
          ? {
            id: inserted.id,
            lifecycleRequestToolId: inserted.lifecycle_request_tool_id,
            eventType: inserted.event_type,
            status: inserted.status as PreparedLifecycleEvent["status"],
            message: inserted.message,
            createdAt: inserted.created_at,
          }
          : event,
      ];
    }),
  );

  return {
    ...run,
    events: run.events.map((event) => insertedByLocalId.get(event.id) ?? event),
  };
}

export function useLifecycleRequests() {
  const { user } = useAuth();
  const [latestRun, setLatestRun] = useState<PreparedLifecycleRun | null>(null);
  const [runHistory, setRunHistory] = useState<PreparedLifecycleRun[]>([]);
  const [isPreparing, setIsPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isDevAuthBypassEnabled) {
      return;
    }

    const localRuns = readLocalRuns();
    setRunHistory(localRuns);
  }, []);

  const loadLifecycleHistory = useCallback(async () => {
    if (!user || isDevAuthBypassEnabled) {
      return;
    }

    setIsPreparing(true);
    setError(null);

    try {
      const { data, error: historyError } = await supabase
        .from("lifecycle_requests")
        .select(`
          id,
          mode,
          target_first_name,
          target_last_name,
          target_personal_email,
          target_work_email,
          status,
          selected_tool_count,
          executable_tool_count,
          manual_tool_count,
          created_at,
          lifecycle_request_tools (
            id,
            integration_id,
            integration_name,
            capability_key,
            capability_status,
            action_label,
            is_executable,
            execution_status,
            execution_detail,
            metadata
          ),
          lifecycle_events (
            id,
            lifecycle_request_tool_id,
            event_type,
            status,
            message,
            created_at
          )
        `)
        .order("created_at", { ascending: false })
        .limit(25);

      if (historyError) {
        throw historyError;
      }

      const runs = ((data ?? []) as RemoteLifecycleRun[]).map(mapRemoteRun);
      setRunHistory(runs);
      setLatestRun((current) => current ?? runs[0] ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load lifecycle history");
    } finally {
      setIsPreparing(false);
    }
  }, [user]);

  useEffect(() => {
    void loadLifecycleHistory();
  }, [loadLifecycleHistory]);

  const selectLifecycleRun = useCallback((run: PreparedLifecycleRun) => {
    setLatestRun(run);
  }, []);

  const persistUpdatedRun = useCallback(async (run: PreparedLifecycleRun) => {
    if (isDevAuthBypassEnabled) {
      setLatestRun(run);
      setRunHistory((current) => [run, ...current.filter((currentRun) => currentRun.id !== run.id)].slice(0, 25));
      writeLocalRun(run);
      return;
    }

    const toolUpdates = run.tools.map((tool) =>
      supabase
        .from("lifecycle_request_tools")
        .update({
          execution_status: tool.executionStatus,
          execution_detail: tool.executionDetail,
        })
        .eq("id", tool.id),
    );

    const toolResults = await Promise.all(toolUpdates);
    const toolUpdateError = toolResults.find((result) => result.error)?.error;
    if (toolUpdateError) {
      throw toolUpdateError;
    }

    const { error: requestUpdateError } = await supabase
      .from("lifecycle_requests")
      .update({ status: run.status })
      .eq("id", run.id);

    if (requestUpdateError) {
      throw requestUpdateError;
    }

    const eventsToInsert = run.events.filter((event) => event.id.startsWith("local-"));
    let persistedRun = run;

    if (eventsToInsert.length > 0) {
      const { data: insertedEvents, error: eventsInsertError } = await supabase
        .from("lifecycle_events")
        .insert(
          eventsToInsert.map((event) => ({
            lifecycle_request_id: run.id,
            lifecycle_request_tool_id: event.lifecycleRequestToolId,
            event_type: event.eventType,
            status: event.status,
            message: event.message,
          })),
        )
        .select("id, lifecycle_request_tool_id, event_type, status, message, created_at");

      if (eventsInsertError) {
        throw eventsInsertError;
      }

      persistedRun = replacePersistedEvents(run, eventsToInsert, (insertedEvents ?? []) as RemoteLifecycleEvent[]);
    }

    setLatestRun(persistedRun);
    setRunHistory((current) => [persistedRun, ...current.filter((currentRun) => currentRun.id !== persistedRun.id)].slice(0, 25));
  }, []);

  const executeTool = useCallback(async (run: PreparedLifecycleRun, tool: PreparedLifecycleTool): Promise<ToolExecutionOutcome> => {
    if (!tool.isExecutable) {
      return {
        tool: {
          ...tool,
          executionStatus: "manual_required",
          executionDetail: "Cette integration n'a pas encore de chemin d'execution fiable dans Stack-T.",
        },
        event: createLifecycleEvent(
          tool.id,
          "manual_required",
          "warning",
          `${tool.integrationName} demande un suivi manuel.`,
        ),
      };
    }

    if (isDevAuthBypassEnabled) {
      return {
        tool: {
          ...tool,
          executionStatus: "blocked",
          executionDetail: "Execution bloquee: connecte Supabase Auth et l'integration avant d'envoyer une action reelle.",
        },
        event: createLifecycleEvent(
          tool.id,
          "execution_blocked",
          "warning",
          `${tool.integrationName} bloque: session Supabase reelle requise.`,
        ),
      };
    }

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      return {
        tool: {
          ...tool,
          executionStatus: "blocked",
          executionDetail: "Execution bloquee: aucune session Supabase active.",
        },
        event: createLifecycleEvent(tool.id, "execution_blocked", "warning", `${tool.integrationName} bloque: session manquante.`),
      };
    }

    const providerTokenKey = getLifecycleProviderTokenStorageKey(tool.integrationId);
    const needsProviderToken = Boolean(providerTokenKey);
    const providerToken = needsProviderToken ? session.provider_token || sessionStorage.getItem(providerTokenKey) : null;

    if (needsProviderToken && !providerToken) {
      return {
        tool: {
          ...tool,
          executionStatus: "blocked",
          executionDetail: `Execution bloquee: reconnecte ${tool.integrationName} pour obtenir un provider token.`,
        },
        event: createLifecycleEvent(
          tool.id,
          "execution_blocked",
          "warning",
          `${tool.integrationName} bloque: provider token manquant.`,
        ),
      };
    }

    if (run.mode === "offboarding") {
      const providerUserId = typeof tool.metadata?.providerUserId === "string" ? tool.metadata.providerUserId : "";

      if (!providerUserId) {
        return {
          tool: {
            ...tool,
            executionStatus: "blocked",
            executionDetail: "Execution bloquee: il faut d'abord matcher le collaborateur avec un utilisateur existant dans l'integration.",
          },
          event: createLifecycleEvent(
            tool.id,
            "execution_blocked",
            "warning",
            `${tool.integrationName} bloque: utilisateur integration non selectionne.`,
          ),
        };
      }
    }

    const executionRequest = buildLifecycleExecutionRequest(run, tool, providerToken);

    if (!executionRequest) {
      return {
        tool: {
          ...tool,
          executionStatus: "manual_required",
          executionDetail: "Aucune Edge Function reelle n'est disponible pour cette integration.",
        },
        event: createLifecycleEvent(tool.id, "manual_required", "warning", `${tool.integrationName} demande un suivi manuel.`),
      };
    }

    try {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${executionRequest.edgeFunctionName}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(executionRequest.body),
      });

      const data = await response.json();

      if (!response.ok || data.error) {
        const errorMessage = data.error || `HTTP ${response.status}`;
        return {
          tool: {
            ...tool,
            executionStatus: "failed",
            executionDetail: errorMessage,
          },
          event: createLifecycleEvent(tool.id, "execution_failed", "error", `${tool.integrationName} a echoue: ${errorMessage}`),
        };
      }

      return {
        tool: {
          ...tool,
          executionStatus: "succeeded",
          executionDetail: data.message || `${tool.integrationName} execute avec succes.`,
        },
        event: createLifecycleEvent(tool.id, "execution_succeeded", "success", `${tool.integrationName} execute avec succes.`),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Execution failed";
      return {
        tool: {
          ...tool,
          executionStatus: "failed",
          executionDetail: message,
        },
        event: createLifecycleEvent(tool.id, "execution_failed", "error", `${tool.integrationName} a echoue: ${message}`),
      };
    }
  }, []);

  const executeLifecycleRun = useCallback(
    async ({ run }: ExecuteLifecycleRunOptions) => {
      setIsPreparing(true);
      setError(null);

      const runningRun: PreparedLifecycleRun = {
        ...run,
        status: "running",
        tools: run.tools.map((tool) => (
          tool.isExecutable && tool.executionStatus === "prepared"
            ? { ...tool, executionStatus: "running", executionDetail: "Execution reelle en cours." }
            : tool
        )),
        events: [
          ...run.events,
          createLifecycleEvent(null, "status_changed", "info", "Execution reelle demarree."),
        ],
      };

      setLatestRun(runningRun);

      try {
        const outcomes = await Promise.all(runningRun.tools.map((tool) => executeTool(runningRun, tool)));
        const nextTools = outcomes.map((outcome) => outcome.tool);
        const nextEvents = [...runningRun.events, ...outcomes.map((outcome) => outcome.event)];
        const nextRun: PreparedLifecycleRun = {
          ...runningRun,
          status: toRunStatus(nextTools),
          tools: nextTools,
          events: nextEvents,
        };

        await persistUpdatedRun(nextRun);
        return { success: true as const, run: nextRun };
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unable to execute lifecycle run";
        setError(message);
        return { success: false as const, error: message };
      } finally {
        setIsPreparing(false);
      }
    },
    [executeTool, persistUpdatedRun],
  );

  const updateLifecycleToolStatus = useCallback(
    async ({ run, toolId, status, detail }: UpdateLifecycleToolStatusInput) => {
      setIsPreparing(true);
      setError(null);

      const targetTool = run.tools.find((tool) => tool.id === toolId);
      if (!targetTool) {
        setIsPreparing(false);
        return { success: false as const, error: "Lifecycle tool not found" };
      }

      const nextTool: PreparedLifecycleTool = {
        ...targetTool,
        executionStatus: status,
        executionDetail: detail || (
          status === "succeeded"
            ? "Action terminee manuellement hors Stack-T."
            : status === "skipped"
              ? "Action ignoree apres revue."
              : status === "failed"
                ? "Action marquee en echec apres revue."
                : "Suivi manuel requis."
        ),
      };
      const nextTools = run.tools.map((tool) => (tool.id === toolId ? nextTool : tool));
      const nextRun: PreparedLifecycleRun = {
        ...run,
        status: toRunStatus(nextTools),
        tools: nextTools,
        events: [
          ...run.events,
          toStatusChangedEvent(nextTool, status, detail),
        ],
      };

      try {
        await persistUpdatedRun(nextRun);
        return { success: true as const, run: nextRun };
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unable to update lifecycle tool status";
        setError(message);
        return { success: false as const, error: message };
      } finally {
        setIsPreparing(false);
      }
    },
    [persistUpdatedRun],
  );

  const retryLifecycleTool = useCallback(
    async ({ run, toolId, detail }: RetryLifecycleToolInput) => {
      setIsPreparing(true);
      setError(null);

      const targetTool = run.tools.find((tool) => tool.id === toolId);
      if (!targetTool) {
        setIsPreparing(false);
        return { success: false as const, error: "Lifecycle tool not found" };
      }

      if (!targetTool.isExecutable) {
        setIsPreparing(false);
        return { success: false as const, error: "Only executable lifecycle tools can be retried" };
      }

      const retryStartedEvent = createLifecycleEvent(
        targetTool.id,
        "status_changed",
        "info",
        `${targetTool.integrationName} retry started${detail ? `: ${detail}` : "."}`,
      );
      const runningTool: PreparedLifecycleTool = {
        ...targetTool,
        executionStatus: "running",
        executionDetail: detail || "Retry execution in progress.",
      };
      const runningRun: PreparedLifecycleRun = {
        ...run,
        status: "running",
        tools: run.tools.map((tool) => (tool.id === toolId ? runningTool : tool)),
        events: [...run.events, retryStartedEvent],
      };

      setLatestRun(runningRun);

      try {
        const outcome = await executeTool(runningRun, runningTool);
        const nextTools = runningRun.tools.map((tool) => (tool.id === toolId ? outcome.tool : tool));
        const nextRun: PreparedLifecycleRun = {
          ...runningRun,
          status: toRunStatus(nextTools),
          tools: nextTools,
          events: [...runningRun.events, outcome.event],
        };

        await persistUpdatedRun(nextRun);
        return { success: true as const, run: nextRun };
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unable to retry lifecycle tool";
        setError(message);
        return { success: false as const, error: message };
      } finally {
        setIsPreparing(false);
      }
    },
    [executeTool, persistUpdatedRun],
  );

  const prepareLifecycleRequest = useCallback(
    async (input: PrepareLifecycleRequestInput) => {
      if (!user) {
        return { success: false as const, error: "Not authenticated" };
      }

      setIsPreparing(true);
      setError(null);

      try {
        if (isDevAuthBypassEnabled) {
          const localRun = buildLocalRun(input);
          const nextRuns = writeLocalRun(localRun);
          setLatestRun(localRun);
          setRunHistory(nextRuns);
          return { success: true as const, run: localRun, isLocal: true };
        }

        const selectedToolCount = input.tools.length;
        const executableToolCount = input.tools.filter((tool) => tool.isExecutable).length;
        const manualToolCount = selectedToolCount - executableToolCount;

        const requestPayload: LifecycleRequestInsert = {
          created_by: user.id,
          mode: input.mode,
          target_first_name: input.employee.firstName || null,
          target_last_name: input.employee.lastName || null,
          target_personal_email: input.employee.personalEmail || null,
          target_work_email: input.employee.workEmail || null,
          target_role: input.employee.role || null,
          team_id: input.employee.teamId || null,
          effective_date: input.employee.effectiveDate || null,
          status: "prepared",
          selected_tool_count: selectedToolCount,
          executable_tool_count: executableToolCount,
          manual_tool_count: manualToolCount,
          metadata: {
            source: "lifecycle_center",
            prepared_in_browser: true,
          },
        };

        const { data: request, error: requestError } = await supabase
          .from("lifecycle_requests")
          .insert(requestPayload)
          .select("id, mode, status, selected_tool_count, executable_tool_count, manual_tool_count, created_at")
          .single();

        if (requestError) throw requestError;

        const toolPayloads: LifecycleToolInsert[] = input.tools.map((tool) => ({
          lifecycle_request_id: request.id,
          integration_id: tool.integrationId,
          integration_name: tool.integrationName,
          capability_key: tool.capabilityKey,
          capability_status: tool.capabilityStatus,
          action_label: tool.actionLabel,
          is_executable: tool.isExecutable,
          execution_status: tool.isExecutable ? "prepared" : "manual_required",
          execution_detail: tool.executionDetail,
          metadata: tool.metadata ?? {},
        }));

        const { data: insertedTools, error: toolsError } = await supabase
          .from("lifecycle_request_tools")
          .insert(toolPayloads)
          .select("id, integration_id, integration_name, capability_key, capability_status, action_label, is_executable, execution_status, execution_detail, metadata");

        if (toolsError) throw toolsError;

        const events: LifecycleEventInsert[] = [
          {
            lifecycle_request_id: request.id,
            actor_id: user.id,
            event_type: "request_prepared",
            status: "info",
            message: `${input.mode === "onboarding" ? "Onboarding" : "Offboarding"} prepare pour ${toTargetEmail(input.employee)}.`,
            metadata: { selected_tool_count: selectedToolCount },
          },
          ...(insertedTools ?? []).map((tool) => ({
            lifecycle_request_id: request.id,
            lifecycle_request_tool_id: tool.id,
            actor_id: user.id,
            event_type: tool.is_executable ? "tool_prepared" : "manual_required",
            status: tool.is_executable ? ("success" as const) : ("warning" as const),
            message: tool.is_executable
              ? `${tool.integration_name} est pret pour execution.`
              : `${tool.integration_name} demande un suivi manuel pour le moment.`,
            metadata: { integration_id: tool.integration_id },
          })),
        ];

        const { data: insertedEvents, error: eventsError } = await supabase
          .from("lifecycle_events")
          .insert(events)
          .select("id, lifecycle_request_tool_id, event_type, status, message, created_at");

        if (eventsError) throw eventsError;

        const run: PreparedLifecycleRun = {
          id: request.id,
          mode: request.mode as LifecycleMode,
          targetName: toTargetName(input.employee),
          targetEmail: toTargetEmail(input.employee),
          targetFirstName: input.employee.firstName,
          targetLastName: input.employee.lastName,
          targetPersonalEmail: input.employee.personalEmail,
          targetWorkEmail: input.employee.workEmail,
          status: request.status as LifecycleRunStatus,
          selectedToolCount: request.selected_tool_count,
          executableToolCount: request.executable_tool_count,
          manualToolCount: request.manual_tool_count,
          createdAt: request.created_at,
          tools: (insertedTools ?? []).map((tool) => ({
            id: tool.id,
            integrationId: tool.integration_id,
            integrationName: tool.integration_name,
            capabilityKey: tool.capability_key,
            capabilityStatus: tool.capability_status as LifecycleCapabilityStatus,
            actionLabel: tool.action_label,
            isExecutable: tool.is_executable,
            executionDetail: tool.execution_detail ?? "",
            executionStatus: tool.execution_status as LifecycleExecutionStatus,
            metadata: (tool.metadata as Record<string, Json>) ?? {},
          })),
          events: (insertedEvents ?? []).map((event) => ({
            id: event.id,
            lifecycleRequestToolId: event.lifecycle_request_tool_id,
            eventType: event.event_type,
            status: event.status as PreparedLifecycleEvent["status"],
            message: event.message,
            createdAt: event.created_at,
          })),
        };

        setLatestRun(run);
        setRunHistory((current) => [run, ...current].slice(0, 25));
        return { success: true as const, run, isLocal: false };
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unable to prepare lifecycle request";
        setError(message);
        return { success: false as const, error: message };
      } finally {
        setIsPreparing(false);
      }
    },
    [user],
  );

  return {
    latestRun,
    runHistory,
    isPreparing,
    error,
    selectLifecycleRun,
    loadLifecycleHistory,
    prepareLifecycleRequest,
    executeLifecycleRun,
    updateLifecycleToolStatus,
    retryLifecycleTool,
  };
}
