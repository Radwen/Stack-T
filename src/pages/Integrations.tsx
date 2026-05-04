import { motion } from "framer-motion";
import { useState, useEffect, useMemo, useRef } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ToolLogo } from "@/components/tools/ToolLogo";
import {
  Plus,
  Check,
  Settings,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  Loader2,
  UserPlus,
  Users,
  CreditCard,
  CalendarClock
} from "lucide-react";
import { AddIntegrationModal } from "@/components/modals/AddIntegrationModal";
import { GoogleWorkspaceModal } from "@/components/modals/GoogleWorkspaceModal";
import { MicrosoftWorkspaceModal } from "@/components/modals/MicrosoftWorkspaceModal";
import { useGoogleAuth } from "@/hooks/useGoogleAuth";
import { useMicrosoftAuth } from "@/hooks/useMicrosoftAuth";
import { useSlackAuth } from "@/hooks/useSlackAuth";
import { SlackWorkspaceModal } from "@/components/modals/SlackWorkspaceModal";
import { useNotionAuth } from "@/hooks/useNotionAuth";
import { NotionWorkspaceModal } from "@/components/modals/NotionWorkspaceModal";
import { useHubSpotAuth } from "@/hooks/useHubSpotAuth";
import { HubSpotWorkspaceModal } from "@/components/modals/HubSpotWorkspaceModal";
import { useOnOffAuth } from "@/hooks/useOnOffAuth";
import { OnOffWorkspaceModal } from "@/components/modals/OnOffWorkspaceModal";
import { useIntegrationRequests } from "@/hooks/useIntegrationRequests";
import { toast } from "sonner";
import {
  CAPABILITY_LABELS,
  CapabilityStatus,
  IntegrationCatalogItem,
  getCatalogSummary,
  getLifecycleCoverage,
  getLiveCapabilityCount,
  listIntegrationCatalog,
} from "@/config/integrationCatalog";

interface Integration {
  id: string;
  workflowIntegrationId?: string;
  name: string;
  description: string;
  category: string;
  priority: IntegrationCatalogItem["priority"];
  connection: IntegrationCatalogItem["connection"];
  capabilities: IntegrationCatalogItem["capabilities"];
  status: "connected" | "available" | "error";
  lastSync?: string;
  actions?: number;
}

const defaultIntegrations: Integration[] = listIntegrationCatalog().map((integration) => ({
  ...integration,
  status: "available",
}));

type FilterStatus = "all" | "connected" | "available" | "requested";

const capabilityStatusClass: Record<CapabilityStatus, string> = {
  live: "border-success/20 bg-success/10 text-success",
  partial: "border-warning/20 bg-warning/10 text-warning",
  planned: "border-border bg-muted/40 text-muted-foreground",
};

const priorityLabel: Record<Integration["priority"], string> = {
  live: "Disponible",
  next: "Prochaine vague",
  planned: "Planifie",
};

const requestStatusLabel: Record<string, string> = {
  requested: "Demandée",
  reviewing: "En revue",
  planned: "Planifiée",
  declined: "Refusée",
  shipped: "Livrée",
};

function isConnectable(integration: Integration) {
  return integration.priority === "live" || integration.priority === "next";
}

function formatRequestDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export default function Integrations() {
  const [filter, setFilter] = useState<FilterStatus>("all");
  const [addIntegrationOpen, setAddIntegrationOpen] = useState(false);
  const [pendingRequestIntegrationId, setPendingRequestIntegrationId] = useState<string | null>(null);
  const [googleConfigOpen, setGoogleConfigOpen] = useState(false);
  const [microsoftConfigOpen, setMicrosoftConfigOpen] = useState(false);
  const [slackConfigOpen, setSlackConfigOpen] = useState(false);
  const [notionConfigOpen, setNotionConfigOpen] = useState(false);
  const [hubspotConfigOpen, setHubspotConfigOpen] = useState(false);
  const [onoffConfigOpen, setOnoffConfigOpen] = useState(false);
  const [integrations, setIntegrations] = useState<Integration[]>(defaultIntegrations);

  const { connectGoogle, isConnecting: isConnectingGoogle, isConnected: isGoogleConnected } = useGoogleAuth();
  const { connectMicrosoft, isConnecting: isConnectingMicrosoft, isConnected: isMicrosoftConnected } = useMicrosoftAuth();
  const { hasToken: isSlackConnected } = useSlackAuth();
  const { hasToken: isNotionConnected } = useNotionAuth();
  const { hasToken: isHubSpotConnected } = useHubSpotAuth();
  const { hasToken: hasOnOffToken, checkOnOffConnection } = useOnOffAuth();
  const {
    error: integrationRequestsError,
    fetchIntegrationRequests,
    isLoading: isLoadingIntegrationRequests,
    requestedIntegrationIds,
    requests: integrationRequests,
  } = useIntegrationRequests();
  const connectionCheckRunRef = useRef(0);
  const catalogSummary = getCatalogSummary();
  const requestedCount = integrationRequests.length;
  const requestedTotal = useMemo(
    () => integrationRequests.reduce((total, request) => total + request.request_count, 0),
    [integrationRequests],
  );
  const requestByIntegrationId = useMemo(
    () => new Map(integrationRequests.map((request) => [request.integration_id, request])),
    [integrationRequests],
  );

  // Check connection status on mount
  useEffect(() => {
    let isCancelled = false;
    const currentRun = ++connectionCheckRunRef.current;

    const isCurrentRun = () => !isCancelled && connectionCheckRunRef.current === currentRun;

    const updateIntegration = (id: string, updates: Partial<Integration>) => {
      if (!isCurrentRun()) {
        return;
      }

      setIntegrations((prev) => prev.map((integration) =>
        integration.id === id
          ? { ...integration, ...updates }
          : integration,
      ));
    };

    const checkConnections = async () => {
      // Get action counts from centralized registry (no DB call needed)
      try {
        const { getActionCountByIntegration } = await import('@/config/workflowActions');
        const actionCounts = getActionCountByIntegration();

        if (!isCurrentRun()) {
          return;
        }

        const syncIntegrationConnection = (
          id: string,
          connected: boolean,
          actions: number,
        ) => {
          updateIntegration(id, connected
            ? {
              status: "connected",
              lastSync: "Connecté",
              actions,
            }
            : {
              status: "available",
              lastSync: undefined,
              actions: undefined,
            });
        };

        syncIntegrationConnection("google", isGoogleConnected, actionCounts.google);
        syncIntegrationConnection("microsoft", isMicrosoftConnected, actionCounts.microsoft);
        syncIntegrationConnection("slack", isSlackConnected, actionCounts.slack);
        syncIntegrationConnection("notion", isNotionConnected, actionCounts.notion);
        syncIntegrationConnection("hubspot", isHubSpotConnected, actionCounts.hubspot);

        if (hasOnOffToken) {
          const isOnOffConnected = await checkOnOffConnection();

          if (!isCurrentRun()) {
            return;
          }

          updateIntegration("onoff", {
            status: isOnOffConnected ? "connected" : "error",
            lastSync: isOnOffConnected ? "Clé API vérifiée" : undefined,
            actions: actionCounts.onoff,
          });
        } else {
          updateIntegration("onoff", {
            status: "available",
            lastSync: undefined,
            actions: undefined,
          });
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        console.error("Error while checking integration connections:", error);
      }
    };

    void checkConnections();

    return () => {
      isCancelled = true;
    };
  }, [
    isGoogleConnected,
    isMicrosoftConnected,
    isSlackConnected,
    isNotionConnected,
    isHubSpotConnected,
    hasOnOffToken,
    checkOnOffConnection,
  ]);

  const handleConnectGoogle = async () => {
    try {
      // Redirect back to integrations page after OAuth
      await connectGoogle("/dashboard/integrations");
    } catch (error) {
      toast.error("Erreur de connexion Google");
    }
  };

  const handleConnectMicrosoft = async () => {
    try {
      await connectMicrosoft("/dashboard/integrations");
    } catch (error) {
      toast.error("Erreur de connexion Microsoft");
    }
  };

  const openIntegrationRequestModal = (integrationId?: string) => {
    setPendingRequestIntegrationId(integrationId ?? null);
    setAddIntegrationOpen(true);
  };

  const filteredIntegrations = integrations.filter((integration) => {
    if (filter === "all") return true;
    if (filter === "connected") return integration.status === "connected" || integration.status === "error";
    if (filter === "requested") return requestedIntegrationIds.has(integration.id);
    return integration.status === "available";
  });

  const connectedCount = integrations.filter(i => i.status === "connected").length;
  const errorCount = integrations.filter(i => i.status === "error").length;

  return (
    <DashboardLayout>
      <div className="p-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="font-display text-display-md text-foreground">Intégrations</h1>
          <p className="mt-1 text-body-md text-muted-foreground">
            Connectez vos outils SaaS pour automatiser vos workflows
          </p>
        </motion.div>

        {/* Stats */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mb-8 flex flex-wrap gap-3"
        >
          <button
            onClick={() => setFilter("all")}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${filter === "all"
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
          >
            Toutes
            <span className="rounded-full bg-background/20 px-2 py-0.5 text-xs">
              {integrations.length}
            </span>
          </button>
          <button
            onClick={() => setFilter("connected")}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${filter === "connected"
              ? "bg-success text-success-foreground"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
          >
            <Check className="h-4 w-4" />
            Connectées
            <span className="rounded-full bg-background/20 px-2 py-0.5 text-xs">
              {connectedCount}
            </span>
          </button>
          <button
            onClick={() => setFilter("available")}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${filter === "available"
              ? "bg-secondary text-secondary-foreground"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
          >
            <Plus className="h-4 w-4" />
            Disponibles
          </button>
          <button
            onClick={() => setFilter("requested")}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${filter === "requested"
              ? "bg-warning text-warning-foreground"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
          >
            <CalendarClock className="h-4 w-4" />
            Demandées
            <span className="rounded-full bg-background/20 px-2 py-0.5 text-xs">
              {requestedCount}
            </span>
          </button>
          {errorCount > 0 && (
            <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20 gap-1">
              <AlertCircle className="h-3 w-3" />
              {errorCount} erreur{errorCount > 1 ? 's' : ''}
            </Badge>
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <div className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <UserPlus className="h-4 w-4" />
              Lifecycle coverage
            </div>
            <p className="mt-2 text-2xl font-semibold text-foreground">
              {catalogSummary.lifecycle}/{catalogSummary.total}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Users className="h-4 w-4" />
              Seat tracking
            </div>
            <p className="mt-2 text-2xl font-semibold text-foreground">
              {catalogSummary.seatTracking}/{catalogSummary.total}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <CreditCard className="h-4 w-4" />
              Spend tracking
            </div>
            <p className="mt-2 text-2xl font-semibold text-foreground">
              {catalogSummary.spendTracking}/{catalogSummary.total}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <CalendarClock className="h-4 w-4" />
              Demandes roadmap
            </div>
            <p className="mt-2 text-2xl font-semibold text-foreground">
              {requestedTotal}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Check className="h-4 w-4" />
              Live connectors
            </div>
            <p className="mt-2 text-2xl font-semibold text-foreground">
              {catalogSummary.live}/{catalogSummary.total}
            </p>
          </div>
        </motion.div>

        {integrationRequestsError && (
          <Alert className="mb-6 border-warning/20 bg-warning/5">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Demandes d'integration non chargees</AlertTitle>
            <AlertDescription>{integrationRequestsError}</AlertDescription>
          </Alert>
        )}

        {/* Integrations grid */}
        {filteredIntegrations.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-muted/30 p-8 text-center">
            <h3 className="font-display text-lg font-semibold text-foreground">
              {filter === "requested"
                ? isLoadingIntegrationRequests ? "Chargement des demandes" : "Aucune integration demandee"
                : "Aucune integration trouvee"}
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {filter === "requested"
                ? "Les demandes sauvegardees apparaitront ici des que Supabase Auth et la base sont connectes."
                : "Modifiez les filtres ou demandez une nouvelle integration."}
            </p>
            {filter === "requested" && (
              <Button className="mt-4" variant="outline" onClick={() => openIntegrationRequestModal()}>
                <Plus className="h-4 w-4" />
                Demander une integration
              </Button>
            )}
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {filteredIntegrations.map((integration, index) => {
            const integrationRequest = requestByIntegrationId.get(integration.id);

            return (
              <motion.div
              key={integration.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 * index }}
              className="group rounded-xl border border-border bg-card p-5 shadow-card transition-all duration-200 hover:shadow-card-hover hover:border-primary/20"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <ToolLogo name={integration.name} size="lg" />
                  <div>
                    <h3 className="font-display font-semibold text-foreground">
                      {integration.name}
                    </h3>
                    <p className="text-xs text-muted-foreground">{integration.category}</p>
                  </div>
                </div>
                {integration.status === "connected" && (
                  <Badge className="bg-success/10 text-success border-0 gap-1">
                    <Check className="h-3 w-3" />
                    Connectée
                  </Badge>
                )}
                {integration.status === "error" && (
                  <Badge variant="destructive" className="gap-1">
                    <AlertCircle className="h-3 w-3" />
                    Erreur
                  </Badge>
                )}
                {integration.status !== "connected" && integrationRequest && (
                  <Badge variant="outline" className="border-warning/20 bg-warning/10 text-warning">
                    {requestStatusLabel[integrationRequest.status] ?? "Demandée"}
                  </Badge>
                )}
              </div>

              <p className="text-sm text-muted-foreground mb-4">
                {integration.description}
              </p>

              <div className="mb-4 flex flex-wrap gap-2">
                {integration.capabilities.slice(0, 6).map((capability) => (
                  <Badge
                    key={`${integration.id}-${capability.id}`}
                    variant="outline"
                    className={capabilityStatusClass[capability.status]}
                  >
                    {CAPABILITY_LABELS[capability.id]}
                  </Badge>
                ))}
              </div>

              {integration.status === "connected" && (
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-4 pb-4 border-b border-border">
                  <span className="flex items-center gap-1">
                    <RefreshCw className="h-3 w-3" />
                    {integration.lastSync}
                  </span>
                  <span>{integration.actions} actions live</span>
                </div>
              )}

              {integration.status !== "connected" && (
                <div className="mb-4 flex items-center justify-between border-b border-border pb-4 text-xs text-muted-foreground">
                  <span>{priorityLabel[integration.priority]}</span>
                  <span>{getLiveCapabilityCount(integration)} live / {getLifecycleCoverage(integration)} lifecycle</span>
                </div>
              )}

              {integrationRequest && integration.status !== "connected" && (
                <div className="mb-4 rounded-md border border-warning/20 bg-warning/5 px-3 py-2 text-xs text-muted-foreground">
                  <div className="flex items-center justify-between gap-3">
                    <span>{integrationRequest.request_count} demande{integrationRequest.request_count > 1 ? "s" : ""}</span>
                    <span>{formatRequestDate(integrationRequest.last_requested_at)}</span>
                  </div>
                  {integrationRequest.notes && (
                    <p className="mt-1 line-clamp-2">{integrationRequest.notes}</p>
                  )}
                </div>
              )}

              <div className="flex gap-2">
                {integration.status === "connected" && (
                  <>
                    <Button
                      variant="soft"
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        if (integration.id === "google") {
                          setGoogleConfigOpen(true);
                        } else if (integration.id === "microsoft") {
                          setMicrosoftConfigOpen(true);
                        } else if (integration.id === "slack") {
                          setSlackConfigOpen(true);
                        } else if (integration.id === "notion") {
                          setNotionConfigOpen(true);
                        } else if (integration.id === "hubspot") {
                          setHubspotConfigOpen(true);
                        } else if (integration.id === "onoff") {
                          setOnoffConfigOpen(true);
                        }
                      }}
                    >
                      <Settings className="h-4 w-4" />
                      Configurer
                    </Button>
                    <Button variant="outline" size="sm">
                      <ExternalLink className="h-4 w-4" />
                    </Button>
                  </>
                )}
                {integration.status === "available" && (
                  integration.id === "google" ? (
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1"
                      onClick={handleConnectGoogle}
                      disabled={isConnectingGoogle}
                    >
                      {isConnectingGoogle ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      {isConnectingGoogle ? "Connexion..." : "Connecter"}
                    </Button>
                  ) : integration.id === "microsoft" ? (
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1"
                      onClick={handleConnectMicrosoft}
                      disabled={isConnectingMicrosoft}
                    >
                      {isConnectingMicrosoft ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      {isConnectingMicrosoft ? "Connexion..." : "Connecter"}
                    </Button>
                  ) : integration.id === "slack" && isConnectable(integration) ? (
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1"
                      onClick={() => setSlackConfigOpen(true)}
                    >
                      <Plus className="h-4 w-4" />
                      Connecter
                    </Button>
                  ) : integration.id === "notion" ? (
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1"
                      onClick={() => setNotionConfigOpen(true)}
                    >
                      <Plus className="h-4 w-4" />
                      Connecter
                    </Button>
                  ) : integration.id === "hubspot" ? (
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1"
                      onClick={() => setHubspotConfigOpen(true)}
                    >
                      <Plus className="h-4 w-4" />
                      Connecter
                    </Button>
                  ) : integration.id === "onoff" ? (
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1"
                      onClick={() => setOnoffConfigOpen(true)}
                    >
                      <Plus className="h-4 w-4" />
                      Connecter
                    </Button>
                  ) : isConnectable(integration) ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => openIntegrationRequestModal(integration.id)}
                    >
                      <Plus className="h-4 w-4" />
                      Demander
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => openIntegrationRequestModal(integration.id)}
                    >
                      {requestedIntegrationIds.has(integration.id) ? "Redemander" : "Demander"}
                    </Button>
                  )
                )}
                {integration.status === "error" && (
                  <Button
                    variant="destructive"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      if (integration.id === "onoff") {
                        setOnoffConfigOpen(true);
                      }
                    }}
                  >
                    <RefreshCw className="h-4 w-4" />
                    Reconnecter
                  </Button>
                )}
              </div>
              </motion.div>
            );
            })}
          </motion.div>
        )}

        {/* Request integration */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="mt-8 rounded-xl border border-dashed border-border bg-muted/30 p-8 text-center"
        >
          <h3 className="font-display text-lg font-semibold text-foreground mb-2">
            Vous ne trouvez pas votre outil ?
          </h3>
          <p className="text-sm text-muted-foreground mb-4">
            Demandez une intégration personnalisée et nous la développerons pour vous.
          </p>
          <Button variant="outline" onClick={() => openIntegrationRequestModal()}>
            <Plus className="h-4 w-4" />
            Demander une intégration
          </Button>
        </motion.div>
      </div>

      <AddIntegrationModal
        open={addIntegrationOpen}
        onOpenChange={(open) => {
          setAddIntegrationOpen(open);
          if (!open) {
            setPendingRequestIntegrationId(null);
          }
        }}
        selectedIntegrationId={pendingRequestIntegrationId}
        onRequested={() => {
          void fetchIntegrationRequests();
        }}
      />
      <GoogleWorkspaceModal
        open={googleConfigOpen}
        onOpenChange={setGoogleConfigOpen}
        onDisconnect={() => {
          setIntegrations(prev => prev.map(int =>
            int.id === "google"
              ? { ...int, status: "available" as const, lastSync: undefined, actions: undefined }
              : int
          ));
          toast.success("Google Workspace déconnecté");
        }}
      />
      <MicrosoftWorkspaceModal
        open={microsoftConfigOpen}
        onOpenChange={setMicrosoftConfigOpen}
        onDisconnect={() => {
          setIntegrations(prev => prev.map(int =>
            int.id === "microsoft"
              ? { ...int, status: "available" as const, lastSync: undefined, actions: undefined }
              : int
          ));
          toast.success("Microsoft 365 déconnecté");
        }}
      />
      <SlackWorkspaceModal
        open={slackConfigOpen}
        onOpenChange={setSlackConfigOpen}
        onDisconnect={() => {
          setIntegrations(prev => prev.map(int =>
            int.id === "slack"
              ? { ...int, status: "available" as const, lastSync: undefined, actions: undefined }
              : int
          ));
          toast.success("Slack déconnecté");
        }}
      />
      <NotionWorkspaceModal
        open={notionConfigOpen}
        onOpenChange={setNotionConfigOpen}
        onDisconnect={() => {
          setIntegrations(prev => prev.map(int =>
            int.id === "notion"
              ? { ...int, status: "available" as const, lastSync: undefined, actions: undefined }
              : int
          ));
          toast.success("Notion déconnecté");
        }}
      />
      <HubSpotWorkspaceModal
        open={hubspotConfigOpen}
        onOpenChange={setHubspotConfigOpen}
        onDisconnect={() => {
          setIntegrations(prev => prev.map(int =>
            int.id === "hubspot"
              ? { ...int, status: "available" as const, lastSync: undefined, actions: undefined }
              : int
          ));
          toast.success("HubSpot déconnecté");
        }}
      />
      <OnOffWorkspaceModal
        open={onoffConfigOpen}
        onOpenChange={setOnoffConfigOpen}
        onDisconnect={() => {
          setIntegrations(prev => prev.map(int =>
            int.id === "onoff"
              ? { ...int, status: "available" as const, lastSync: undefined, actions: undefined }
              : int
          ));
        }}
      />
    </DashboardLayout>
  );
}
