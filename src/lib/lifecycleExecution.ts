export type LifecycleExecutionMode = "onboarding" | "offboarding";

export interface LifecycleExecutionRunSnapshot {
  mode: LifecycleExecutionMode;
  targetName: string;
  targetEmail: string;
  targetFirstName: string;
  targetLastName: string;
  targetPersonalEmail: string;
}

export interface LifecycleExecutionToolSnapshot {
  integrationId: string;
  metadata?: Record<string, unknown>;
}

export interface LifecycleExecutionRequest {
  edgeFunctionName: string;
  body: Record<string, unknown>;
}

export function getLifecycleProviderTokenStorageKey(integrationId: string) {
  if (integrationId === "google") {
    return "google_provider_token";
  }

  if (integrationId === "microsoft") {
    return "microsoft_provider_token";
  }

  return null;
}

export function buildLifecycleExecutionRequest(
  run: LifecycleExecutionRunSnapshot,
  tool: LifecycleExecutionToolSnapshot,
  providerToken: string | null,
): LifecycleExecutionRequest | null {
  const providerUserId = typeof tool.metadata?.providerUserId === "string" ? tool.metadata.providerUserId : "";

  if (tool.integrationId === "onoff") {
    if (run.mode !== "offboarding" || !providerUserId) {
      return null;
    }

    return {
      edgeFunctionName: "manage-onoff-member",
      body: {
        action: "delete_member",
        memberId: providerUserId,
      },
    };
  }

  const edgeFunctionName =
    tool.integrationId === "google"
      ? "manage-google-user"
      : tool.integrationId === "microsoft"
        ? "manage-microsoft-user"
        : null;

  if (!edgeFunctionName) {
    return null;
  }

  if (!providerToken) {
    return null;
  }

  if (run.mode === "onboarding") {
    return {
      edgeFunctionName,
      body: {
        action: "create",
        provider_token: providerToken,
        firstName: run.targetFirstName || run.targetName.split(" ")[0] || "",
        lastName: run.targetLastName || run.targetName.split(" ").slice(1).join(" ") || "",
        personalEmail: run.targetPersonalEmail || run.targetEmail,
        displayName: run.targetName,
      },
    };
  }

  if (!providerUserId) {
    return null;
  }

  return {
    edgeFunctionName,
    body: {
      action: "suspend",
      provider_token: providerToken,
      userId: providerUserId,
    },
  };
}
