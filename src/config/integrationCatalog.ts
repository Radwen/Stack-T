export type CapabilityStatus = "live" | "partial" | "planned";

export type IntegrationCapabilityId =
  | "listUsers"
  | "createUser"
  | "suspendUser"
  | "deleteUser"
  | "seatUsage"
  | "billing"
  | "renewals";

export interface IntegrationCapability {
  id: IntegrationCapabilityId;
  status: CapabilityStatus;
  note?: string;
}

export interface IntegrationCatalogItem {
  id: string;
  workflowIntegrationId?: string;
  name: string;
  description: string;
  category: string;
  priority: "live" | "next" | "planned";
  connection: "oauth" | "api_key" | "planned";
  capabilities: IntegrationCapability[];
  edgeFunctions?: Partial<Record<IntegrationCapabilityId, string>>;
  requiredScopes?: string[];
  requiredSecrets?: string[];
  caveats?: string[];
}

export const CAPABILITY_LABELS: Record<IntegrationCapabilityId, string> = {
  listUsers: "Users",
  createUser: "Create",
  suspendUser: "Suspend",
  deleteUser: "Delete",
  seatUsage: "Seats",
  billing: "Spend",
  renewals: "Renewals",
};

export const CAPABILITY_DESCRIPTIONS: Record<IntegrationCapabilityId, string> = {
  listUsers: "Synchronise les utilisateurs existants.",
  createUser: "Cree ou invite un nouvel utilisateur.",
  suspendUser: "Suspend l'acces sans supprimer le compte.",
  deleteUser: "Supprime ou desactive un utilisateur.",
  seatUsage: "Lit les licences achetees, assignees et libres.",
  billing: "Remonte le cout et les donnees de facturation.",
  renewals: "Suit les dates de renouvellement et de preavis.",
};

const userLifecycleCapabilities: IntegrationCapabilityId[] = [
  "listUsers",
  "createUser",
  "suspendUser",
  "deleteUser",
];

function capabilities(
  live: IntegrationCapabilityId[],
  partial: IntegrationCapabilityId[] = [],
  planned: IntegrationCapabilityId[] = [],
): IntegrationCapability[] {
  const seen = new Set<IntegrationCapabilityId>();

  return [
    ...live.map((id) => ({ id, status: "live" as const })),
    ...partial.map((id) => ({ id, status: "partial" as const })),
    ...planned.map((id) => ({ id, status: "planned" as const })),
  ].filter((capability) => {
    if (seen.has(capability.id)) {
      return false;
    }
    seen.add(capability.id);
    return true;
  });
}

export const INTEGRATION_CATALOG: IntegrationCatalogItem[] = [
  {
    id: "google",
    workflowIntegrationId: "google",
    name: "Google Workspace",
    description: "Comptes, groupes, licences et productivite Google.",
    category: "Productivite",
    priority: "live",
    connection: "oauth",
    capabilities: capabilities(
      ["listUsers", "createUser", "suspendUser", "deleteUser"],
      ["seatUsage", "billing", "renewals"],
    ),
    edgeFunctions: {
      listUsers: "list-google-users",
      createUser: "manage-google-user",
      suspendUser: "manage-google-user",
      deleteUser: "manage-google-user",
    },
    requiredScopes: [
      "openid",
      "email",
      "profile",
      "https://www.googleapis.com/auth/admin.directory.user",
    ],
    caveats: [
      "Lifecycle execution requires a real Supabase Auth session and Google provider token.",
      "Billing and renewal data are not automated yet.",
    ],
  },
  {
    id: "microsoft",
    workflowIntegrationId: "microsoft",
    name: "Microsoft 365",
    description: "Utilisateurs, licences et suite Microsoft.",
    category: "Productivite",
    priority: "live",
    connection: "oauth",
    capabilities: capabilities(
      ["listUsers", "createUser", "suspendUser", "deleteUser"],
      ["seatUsage"],
      ["billing", "renewals"],
    ),
    edgeFunctions: {
      listUsers: "list-microsoft-users",
      createUser: "manage-microsoft-user",
      suspendUser: "manage-microsoft-user",
      deleteUser: "manage-microsoft-user",
    },
    requiredScopes: [
      "openid",
      "profile",
      "email",
      "User.ReadWrite.All",
      "Directory.ReadWrite.All",
    ],
    caveats: [
      "Lifecycle execution requires a real Supabase Auth session and Microsoft provider token.",
      "Billing and renewal data are not automated yet.",
    ],
  },
  {
    id: "slack",
    workflowIntegrationId: "slack",
    name: "Slack",
    description: "Messagerie d'equipe et acces collaborateurs.",
    category: "Communication",
    priority: "live",
    connection: "oauth",
    capabilities: capabilities(["listUsers"], ["createUser", "deleteUser", "seatUsage"], ["suspendUser", "billing", "renewals"]),
    edgeFunctions: {
      listUsers: "list-slack-users",
    },
    requiredScopes: ["users:read", "users:read.email", "team:read"],
    requiredSecrets: ["SLACK_CLIENT_ID", "SLACK_CLIENT_SECRET"],
    caveats: [
      "Current repo supports OAuth and paginated user listing only.",
      "Slack invite/remove APIs are Enterprise Grid Admin APIs and are not wired as executable lifecycle actions.",
      "Seat usage is estimated from active listed users until purchased seats are available from a billing or admin source.",
    ],
  },
  {
    id: "hubspot",
    workflowIntegrationId: "hubspot",
    name: "HubSpot",
    description: "CRM, utilisateurs Sales et acces aux equipes.",
    category: "CRM",
    priority: "live",
    connection: "oauth",
    capabilities: capabilities(["listUsers"], ["createUser"], ["deleteUser", "seatUsage", "billing", "renewals"]),
    edgeFunctions: {
      listUsers: "list-hubspot-users",
    },
    requiredScopes: ["oauth", "settings.users.read"],
    requiredSecrets: ["HUBSPOT_CLIENT_ID", "HUBSPOT_CLIENT_SECRET"],
    caveats: [
      "Current repo supports OAuth and paginated user listing only.",
      "HubSpot provisioning APIs support create/update/archive with settings.users.write, but Stack-T has no tested write Edge Function yet.",
      "Permission sets with paid seats can require settings.billing.write before assignments can be automated.",
    ],
  },
  {
    id: "notion",
    workflowIntegrationId: "notion",
    name: "Notion",
    description: "Documentation, wiki et espaces collaboratifs.",
    category: "Productivite",
    priority: "live",
    connection: "oauth",
    capabilities: capabilities(["listUsers"], [], ["createUser", "deleteUser", "seatUsage", "billing", "renewals"]),
    edgeFunctions: {
      listUsers: "list-notion-users",
    },
    requiredScopes: ["Notion user information capability"],
    requiredSecrets: ["NOTION_CLIENT_ID", "NOTION_CLIENT_SECRET"],
    caveats: [
      "Current repo supports OAuth and paginated user listing only.",
      "The public Notion API does not invite or remove workspace members through the normal OAuth connector.",
      "Notion SCIM can provision and remove users, but it is Enterprise-only and would need a separate SCIM token flow.",
    ],
  },
  {
    id: "onoff",
    workflowIntegrationId: "onoff",
    name: "OnOff Business",
    description: "Telephonie cloud, membres et numeros professionnels.",
    category: "Telephonie",
    priority: "live",
    connection: "api_key",
    capabilities: capabilities(["listUsers", "deleteUser"], ["seatUsage"], ["createUser"], ["suspendUser", "billing", "renewals"]),
    edgeFunctions: {
      listUsers: "list-onoff-members",
      deleteUser: "manage-onoff-member",
    },
    caveats: [
      "Edge Functions verify the Supabase caller and admin/manager role before using the server-stored API key.",
      "Offboarding uses the documented member delete endpoint; no reversible suspend endpoint is wired today.",
      "Spend and renewal data are not automated yet.",
    ],
  },
  {
    id: "lemlist",
    name: "Lemlist",
    description: "Outbound sales, sequences et comptes SDR.",
    category: "Sales engagement",
    priority: "next",
    connection: "api_key",
    capabilities: capabilities([], userLifecycleCapabilities, ["seatUsage", "billing", "renewals"]),
  },
  {
    id: "lusha",
    name: "Lusha",
    description: "Prospection, credits et enrichissement commercial.",
    category: "Sales intelligence",
    priority: "next",
    connection: "api_key",
    capabilities: capabilities([], ["listUsers", "seatUsage"], ["createUser", "deleteUser", "billing", "renewals"]),
  },
  {
    id: "salesforce",
    name: "Salesforce",
    description: "CRM enterprise, profils et permissions Sales.",
    category: "CRM",
    priority: "next",
    connection: "oauth",
    capabilities: capabilities([], userLifecycleCapabilities, ["seatUsage", "billing", "renewals"]),
  },
  {
    id: "pipedrive",
    name: "Pipedrive",
    description: "CRM commercial pour pipelines et equipes Sales.",
    category: "CRM",
    priority: "planned",
    connection: "api_key",
    capabilities: capabilities([], [], [...userLifecycleCapabilities, "seatUsage", "billing", "renewals"]),
  },
  {
    id: "zendesk",
    name: "Zendesk",
    description: "Support client, agents et licences service.",
    category: "Support",
    priority: "planned",
    connection: "oauth",
    capabilities: capabilities([], [], [...userLifecycleCapabilities, "seatUsage", "billing", "renewals"]),
    caveats: [
      "Roadmap candidate only: no OAuth hook, Edge Function, or workflow action exists yet.",
      "Capability statuses must be audited against a real Zendesk tenant before any lifecycle claim becomes live.",
    ],
  },
  {
    id: "apollo",
    name: "Apollo",
    description: "Prospection, sequences et credits commerciaux.",
    category: "Sales intelligence",
    priority: "planned",
    connection: "api_key",
    capabilities: capabilities([], [], ["listUsers", "createUser", "deleteUser", "seatUsage", "billing", "renewals"]),
    caveats: [
      "Roadmap candidate only: no API-key storage flow, Edge Function, or workflow action exists yet.",
      "Treat credit usage separately from seat usage during the first connector audit.",
    ],
  },
  {
    id: "cognism",
    name: "Cognism",
    description: "Enrichissement commercial, credits et comptes sales.",
    category: "Sales intelligence",
    priority: "planned",
    connection: "api_key",
    capabilities: capabilities([], [], ["listUsers", "seatUsage", "billing", "renewals"]),
    caveats: [
      "Roadmap candidate only: no API-key storage flow, Edge Function, or workflow action exists yet.",
      "Credit consumption and license counts need separate product fields before this becomes actionable.",
    ],
  },
  {
    id: "outreach",
    name: "Outreach",
    description: "Sales engagement, sequences et comptes SDR.",
    category: "Sales engagement",
    priority: "planned",
    connection: "oauth",
    capabilities: capabilities([], [], [...userLifecycleCapabilities, "seatUsage", "billing", "renewals"]),
    caveats: [
      "Roadmap candidate only: no OAuth hook, Edge Function, or workflow action exists yet.",
      "Provisioning and license capabilities must be audited before this can become a workflow action.",
    ],
  },
  {
    id: "salesloft",
    name: "Salesloft",
    description: "Sales engagement, cadences et comptes commerciaux.",
    category: "Sales engagement",
    priority: "planned",
    connection: "oauth",
    capabilities: capabilities([], [], [...userLifecycleCapabilities, "seatUsage", "billing", "renewals"]),
    caveats: [
      "Roadmap candidate only: no OAuth hook, Edge Function, or workflow action exists yet.",
      "Provisioning and license capabilities must be audited before this can become a workflow action.",
    ],
  },
  {
    id: "aircall",
    name: "Aircall",
    description: "Telephonie Sales et support.",
    category: "Telephonie",
    priority: "planned",
    connection: "oauth",
    capabilities: capabilities([], [], [...userLifecycleCapabilities, "seatUsage", "billing", "renewals"]),
  },
  {
    id: "payfit",
    name: "Payfit",
    description: "Paie, RH et arrivees/departs collaborateurs.",
    category: "RH",
    priority: "planned",
    connection: "planned",
    capabilities: capabilities([], [], [...userLifecycleCapabilities, "billing", "renewals"]),
  },
  {
    id: "github",
    name: "GitHub",
    description: "Acces developpeurs, organisations et equipes.",
    category: "Developpement",
    priority: "planned",
    connection: "oauth",
    capabilities: capabilities([], [], [...userLifecycleCapabilities, "seatUsage", "billing", "renewals"]),
  },
  {
    id: "figma",
    name: "Figma",
    description: "Design collaboratif et licences produit/design.",
    category: "Design",
    priority: "planned",
    connection: "oauth",
    capabilities: capabilities([], [], ["listUsers", "createUser", "deleteUser", "seatUsage", "billing", "renewals"]),
  },
  {
    id: "deel",
    name: "Deel",
    description: "Contrats, paie internationale et arrivees employes.",
    category: "RH",
    priority: "planned",
    connection: "oauth",
    capabilities: capabilities([], [], ["listUsers", "createUser", "deleteUser", "billing", "renewals"]),
  },
];

export function listIntegrationCatalog() {
  return INTEGRATION_CATALOG;
}

export function getIntegrationCatalogItem(id: string) {
  return INTEGRATION_CATALOG.find((integration) => integration.id === id || integration.workflowIntegrationId === id);
}

export function getCapabilityStatus(
  integration: IntegrationCatalogItem,
  capabilityId: IntegrationCapabilityId,
): CapabilityStatus | null {
  return integration.capabilities.find((capability) => capability.id === capabilityId)?.status ?? null;
}

export function getLiveCapabilityCount(integration: IntegrationCatalogItem) {
  return integration.capabilities.filter((capability) => capability.status === "live").length;
}

export function getLifecycleCoverage(integration: IntegrationCatalogItem) {
  return userLifecycleCapabilities.filter((capabilityId) => {
    const status = getCapabilityStatus(integration, capabilityId);
    return status === "live" || status === "partial";
  }).length;
}

export function getCatalogSummary() {
  return INTEGRATION_CATALOG.reduce(
    (summary, integration) => {
      const seatUsageStatus = getCapabilityStatus(integration, "seatUsage");
      const billingStatus = getCapabilityStatus(integration, "billing");

      summary.total += 1;
      if (integration.priority === "live") {
        summary.live += 1;
      }
      if (getLifecycleCoverage(integration) > 0) {
        summary.lifecycle += 1;
      }
      if (seatUsageStatus === "live" || seatUsageStatus === "partial") {
        summary.seatTracking += 1;
      }
      if (billingStatus === "live" || billingStatus === "partial") {
        summary.spendTracking += 1;
      }
      return summary;
    },
    { total: 0, live: 0, lifecycle: 0, seatTracking: 0, spendTracking: 0 },
  );
}
