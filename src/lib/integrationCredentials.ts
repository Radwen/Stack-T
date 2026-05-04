import { supabase } from "@/integrations/supabase/client";

type CredentialIntegrationId = "slack" | "hubspot" | "notion";

export async function getStoredIntegrationCredentialStatus(integrationId: CredentialIntegrationId) {
  const { data, error } = await supabase.functions.invoke("manage-integration-credential", {
    body: {
      action: "status",
      integration_id: integrationId,
      credential_type: "oauth_token",
    },
  });

  if (error) {
    throw error;
  }

  return data?.connected === true;
}

export async function storeIntegrationCredential(integrationId: CredentialIntegrationId, token: string) {
  const { data, error } = await supabase.functions.invoke("manage-integration-credential", {
    body: {
      action: "upsert",
      integration_id: integrationId,
      credential_type: "oauth_token",
      secret_value: token,
    },
  });

  if (error) {
    throw error;
  }

  if (data?.error) {
    throw new Error(data.error);
  }
}

export async function deleteIntegrationCredential(integrationId: CredentialIntegrationId) {
  const { data, error } = await supabase.functions.invoke("manage-integration-credential", {
    body: {
      action: "delete",
      integration_id: integrationId,
      credential_type: "oauth_token",
    },
  });

  if (error) {
    throw error;
  }

  if (data?.error) {
    throw new Error(data.error);
  }
}
