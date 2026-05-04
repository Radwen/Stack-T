import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Loader2,
  Play,
  RotateCcw,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { ToolLogo } from "@/components/tools/ToolLogo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CAPABILITY_LABELS,
  CapabilityStatus,
  IntegrationCapabilityId,
  IntegrationCatalogItem,
  getCapabilityStatus,
  listIntegrationCatalog,
} from "@/config/integrationCatalog";
import { useGoogleAuth } from "@/hooks/useGoogleAuth";
import {
  LifecycleEmployeeDraft,
  LifecycleExecutionStatus,
  LifecycleMode,
  LifecycleRunStatus,
  useLifecycleRequests,
} from "@/hooks/useLifecycleRequests";
import { useMicrosoftAuth } from "@/hooks/useMicrosoftAuth";
import { useOnOffAuth } from "@/hooks/useOnOffAuth";
import { useTeams } from "@/hooks/useTeams";
import { cn } from "@/lib/utils";

type StepId = "details" | "tools" | "review" | "results";
type HistoryModeFilter = "all" | LifecycleMode;

type MatchedProviderUser = {
  id: string;
  email: string;
  name: string;
};

type OffboardingDirectoryUser = {
  key: string;
  email: string;
  name: string;
  accounts: Record<string, MatchedProviderUser>;
};

const steps: Array<{ id: StepId; label: string }> = [
  { id: "details", label: "Collaborateur" },
  { id: "tools", label: "Outils" },
  { id: "review", label: "Revue" },
  { id: "results", label: "Resultats" },
];

const statusClass: Record<CapabilityStatus, string> = {
  live: "border-success/20 bg-success/10 text-success",
  partial: "border-warning/20 bg-warning/10 text-warning",
  planned: "border-border bg-muted/40 text-muted-foreground",
};

const statusLabel: Record<CapabilityStatus, string> = {
  live: "Live",
  partial: "Partiel",
  planned: "Planifie",
};

const lifecycleActionByMode: Record<LifecycleMode, IntegrationCapabilityId> = {
  onboarding: "createUser",
  offboarding: "suspendUser",
};

const fallbackOffboardingAction: IntegrationCapabilityId = "deleteUser";

const executableIntegrations = new Set(["google", "microsoft", "onoff"]);

const runStatusLabel: Record<LifecycleRunStatus, string> = {
  prepared: "Prepare",
  running: "En cours",
  completed: "Termine",
  failed: "Echec",
  blocked: "Bloque",
  cancelled: "Annule",
};

const executionStatusLabel: Record<LifecycleExecutionStatus, string> = {
  prepared: "Prepare",
  manual_required: "Manuel",
  running: "En cours",
  succeeded: "Reussi",
  failed: "Echec",
  blocked: "Bloque",
  skipped: "Ignore",
};

const executionStatusClass: Record<LifecycleExecutionStatus, string> = {
  prepared: "border-primary/20 bg-primary/5 text-primary",
  manual_required: "border-warning/20 bg-warning/10 text-warning",
  running: "border-primary/20 bg-primary/5 text-primary",
  succeeded: "border-success/20 bg-success/10 text-success",
  failed: "border-destructive/20 bg-destructive/5 text-destructive",
  blocked: "border-warning/20 bg-warning/10 text-warning",
  skipped: "border-border bg-muted/40 text-muted-foreground",
};

function getLifecycleCapability(integration: IntegrationCatalogItem, mode: LifecycleMode) {
  const primaryCapability = lifecycleActionByMode[mode];
  const primaryStatus = getCapabilityStatus(integration, primaryCapability);

  if (mode !== "offboarding" || primaryStatus === "live") {
    return { capability: primaryCapability, status: primaryStatus };
  }

  const fallbackStatus = getCapabilityStatus(integration, fallbackOffboardingAction);
  if (fallbackStatus === "live" || !primaryStatus) {
    return {
      capability: fallbackOffboardingAction,
      status: fallbackStatus,
    };
  }

  return { capability: primaryCapability, status: null };
}

function getLifecycleStatus(integration: IntegrationCatalogItem, mode: LifecycleMode) {
  return getLifecycleCapability(integration, mode).status;
}

function getActionLabel(mode: LifecycleMode, integration: IntegrationCatalogItem) {
  if (mode === "onboarding") {
    return "Creer ou inviter l'utilisateur";
  }

  const suspendStatus = getCapabilityStatus(integration, "suspendUser");
  if (suspendStatus) {
    return "Suspendre ou desactiver l'acces";
  }

  return "Supprimer ou retirer l'acces";
}

function getOffboardingSemantics(integration: IntegrationCatalogItem) {
  if (integration.id === "google") {
    return {
      label: "Suspension Google Workspace",
      detail: "Le compte utilisateur est suspendu; il n'est pas supprime definitivement.",
    };
  }

  if (integration.id === "microsoft") {
    return {
      label: "Blocage de connexion Microsoft 365",
      detail: "La connexion est bloquee; la boite et les donnees ne sont pas supprimees.",
    };
  }

  if (integration.id === "onoff") {
    return {
      label: "Suppression OnOff Business",
      detail: "Le membre est supprime via l'API OnOff; reassigner les numeros avant execution si necessaire.",
    };
  }

  if (getCapabilityStatus(integration, "suspendUser")) {
    return {
      label: "Suspension ou desactivation",
      detail: "Stack-T privilegie une action reversible quand l'integration le permet.",
    };
  }

  if (getCapabilityStatus(integration, "deleteUser")) {
    return {
      label: "Retrait ou suppression",
      detail: "Action potentiellement destructive; verifier les restrictions de l'outil avant execution.",
    };
  }

  return {
    label: "Suivi manuel",
    detail: "Aucune action fiable n'est executable depuis Stack-T pour cet outil.",
  };
}

function getExecutionReadiness(integration: IntegrationCatalogItem, mode: LifecycleMode) {
  const status = getLifecycleStatus(integration, mode);

  if (status === "live" && executableIntegrations.has(integration.id)) {
    return {
      label: "Executable",
      className: "border-success/20 bg-success/10 text-success",
      detail: integration.id === "onoff"
        ? "Suppression membre disponible via Edge Function OnOff."
        : "Action backend disponible pour le MVP.",
    };
  }

  if (status === "live" || status === "partial") {
    return {
      label: "A verifier",
      className: "border-warning/20 bg-warning/10 text-warning",
      detail: "Capacite detectee, execution a confirmer avant live.",
    };
  }

  return {
    label: "Manuel",
    className: "border-border bg-muted/40 text-muted-foreground",
    detail: "Pas d'execution fiable dans le repo pour le moment.",
  };
}

export default function Lifecycle() {
  const navigate = useNavigate();
  const { runId: routeRunId } = useParams();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<LifecycleMode>("onboarding");
  const [currentStep, setCurrentStep] = useState<StepId>("details");
  const [historyModeFilter, setHistoryModeFilter] = useState<HistoryModeFilter>("all");
  const [offboardingConfirmed, setOffboardingConfirmed] = useState(false);
  const [matchedProviderUsers, setMatchedProviderUsers] = useState<Record<string, string>>({});
  const [toolResolutionNotes, setToolResolutionNotes] = useState<Record<string, string>>({});
  const [selectedOffboardingUserKey, setSelectedOffboardingUserKey] = useState("");
  const [selectedToolIds, setSelectedToolIds] = useState<string[]>(["google", "microsoft"]);
  const [employee, setEmployee] = useState<LifecycleEmployeeDraft>({
    firstName: "",
    lastName: "",
    personalEmail: "",
    workEmail: "",
    role: "",
    teamId: "",
    effectiveDate: "",
  });
  const { teams, isLoading: isTeamsLoading } = useTeams();
  const {
    googleUsers,
    isConnected: isGoogleConnected,
    isLoadingUsers: isLoadingGoogleUsers,
    fetchGoogleUsers,
  } = useGoogleAuth();
  const {
    microsoftUsers,
    isConnected: isMicrosoftConnected,
    isLoadingUsers: isLoadingMicrosoftUsers,
    fetchMicrosoftUsers,
  } = useMicrosoftAuth();
  const {
    members: onoffMembers,
    hasToken: hasOnOffToken,
    isLoadingMembers: isLoadingOnOffMembers,
    fetchOnOffMembers,
  } = useOnOffAuth();
  const {
    latestRun,
    runHistory,
    isPreparing,
    selectLifecycleRun,
    prepareLifecycleRequest,
    executeLifecycleRun,
    updateLifecycleToolStatus,
    retryLifecycleTool,
  } = useLifecycleRequests();

  const catalog = useMemo(() => listIntegrationCatalog(), []);
  const googleUserOptions = useMemo(
    () => googleUsers.map((user) => ({ id: user.id, email: user.email, name: user.name })),
    [googleUsers],
  );
  const microsoftUserOptions = useMemo(
    () => microsoftUsers.map((user) => ({ id: user.id, email: user.email, name: user.name })),
    [microsoftUsers],
  );
  const onoffUserOptions = useMemo(
    () =>
      onoffMembers
        .filter((member) => member.email)
        .map((member) => ({
          id: member.id,
          email: member.email as string,
          name: member.name,
        })),
    [onoffMembers],
  );
  const offboardingDirectoryUsers = useMemo(() => {
    const byEmail = new Map<string, OffboardingDirectoryUser>();

    const addAccount = (integrationId: string, providerUser: MatchedProviderUser) => {
      const normalizedEmail = providerUser.email.toLowerCase();
      const current = byEmail.get(normalizedEmail) ?? {
        key: normalizedEmail,
        email: providerUser.email,
        name: providerUser.name || providerUser.email,
        accounts: {},
      };

      current.accounts[integrationId] = providerUser;
      byEmail.set(normalizedEmail, current);
    };

    googleUserOptions.forEach((providerUser) => addAccount("google", providerUser));
    microsoftUserOptions.forEach((providerUser) => addAccount("microsoft", providerUser));
    onoffUserOptions.forEach((providerUser) => addAccount("onoff", providerUser));

    return Array.from(byEmail.values()).sort((first, second) => first.email.localeCompare(second.email));
  }, [googleUserOptions, microsoftUserOptions, onoffUserOptions]);
  const selectedOffboardingUser = useMemo(
    () => offboardingDirectoryUsers.find((user) => user.key === selectedOffboardingUserKey) ?? null,
    [offboardingDirectoryUsers, selectedOffboardingUserKey],
  );
  const visibleCatalog = useMemo(() => {
    if (mode !== "offboarding") {
      return catalog;
    }

    if (!selectedOffboardingUser) {
      return [];
    }

    const accountIntegrationIds = new Set(Object.keys(selectedOffboardingUser.accounts));
    return catalog.filter((integration) => accountIntegrationIds.has(integration.id));
  }, [catalog, mode, selectedOffboardingUser]);
  const getIntegrationName = (integrationId: string) =>
    catalog.find((integration) => integration.id === integrationId)?.name ?? integrationId;
  const selectedTools = useMemo(
    () => visibleCatalog.filter((integration) => selectedToolIds.includes(integration.id)),
    [visibleCatalog, selectedToolIds],
  );
  const executableCount = selectedTools.filter(
    (integration) => getExecutionReadiness(integration, mode).label === "Executable",
  ).length;
  const manualCount = selectedTools.length - executableCount;
  const activeStepIndex = steps.findIndex((step) => step.id === currentStep);
  const selectedRunId = routeRunId ?? searchParams.get("run");
  const targetEmail = employee.workEmail || employee.personalEmail;
  const offboardingAccountIssues = useMemo(() => {
    if (mode !== "offboarding") {
      return [];
    }

    return selectedTools.filter((integration) => {
      return executableIntegrations.has(integration.id) && !matchedProviderUsers[integration.id];
    });
  }, [matchedProviderUsers, mode, selectedTools]);
  const canReview = selectedTools.length > 0;
  const canPrepareRun =
    canReview &&
    Boolean(targetEmail) &&
    (mode !== "offboarding" || (
      offboardingConfirmed &&
      Boolean(selectedOffboardingUser) &&
      offboardingAccountIssues.length === 0
    ));
  const filteredRunHistory = useMemo(
    () =>
      runHistory.filter((run) => historyModeFilter === "all" || run.mode === historyModeFilter),
    [historyModeFilter, runHistory],
  );

  useEffect(() => {
    if (!selectedRunId || latestRun?.id === selectedRunId) {
      return;
    }

    const matchingRun = runHistory.find((run) => run.id === selectedRunId);
    if (matchingRun) {
      selectLifecycleRun(matchingRun);
      setCurrentStep("results");
    }
  }, [latestRun?.id, runHistory, selectedRunId, selectLifecycleRun]);
  const getProviderUsers = (integrationId: string): MatchedProviderUser[] => {
    if (integrationId === "google") {
      return googleUserOptions;
    }

    if (integrationId === "microsoft") {
      return microsoftUserOptions;
    }

    if (integrationId === "onoff") {
      return onoffUserOptions;
    }

    return [];
  };
  const canLoadProviderUsers = (integrationId: string) => (
    integrationId === "google"
      ? isGoogleConnected
      : integrationId === "microsoft"
        ? isMicrosoftConnected
        : integrationId === "onoff"
          ? hasOnOffToken
          : false
  );
  const isLoadingProviderUsers = (integrationId: string) => (
    integrationId === "google"
      ? isLoadingGoogleUsers
      : integrationId === "microsoft"
        ? isLoadingMicrosoftUsers
        : integrationId === "onoff"
          ? isLoadingOnOffMembers
          : false
  );

  useEffect(() => {
    setOffboardingConfirmed(false);
    setMatchedProviderUsers({});
    setSelectedOffboardingUserKey("");

    if (mode === "offboarding") {
      setSelectedToolIds([]);
      setEmployee((current) => ({
        ...current,
        firstName: "",
        lastName: "",
        personalEmail: "",
        workEmail: "",
      }));
      return;
    }

    setSelectedToolIds(["google", "microsoft"]);
  }, [mode]);

  useEffect(() => {
    if (mode !== "offboarding" || !selectedOffboardingUser) {
      return;
    }

    const accountIds = Object.keys(selectedOffboardingUser.accounts);
    const [firstName = "", ...lastNameParts] = selectedOffboardingUser.name.split(" ");

    setSelectedToolIds(accountIds);
    setMatchedProviderUsers(
      Object.fromEntries(
        Object.entries(selectedOffboardingUser.accounts).map(([integrationId, providerUser]) => [
          integrationId,
          providerUser.id,
        ]),
      ),
    );
    setEmployee((current) => ({
      ...current,
      firstName,
      lastName: lastNameParts.join(" "),
      personalEmail: "",
      workEmail: selectedOffboardingUser.email,
    }));
  }, [mode, selectedOffboardingUser]);

  const updateEmployee = (key: keyof LifecycleEmployeeDraft, value: string) => {
    setEmployee((current) => ({ ...current, [key]: value }));
  };

  const toggleTool = (toolId: string, checked: boolean) => {
    setSelectedToolIds((current) =>
      checked ? [...new Set([...current, toolId])] : current.filter((id) => id !== toolId),
    );
  };

  const goToNextStep = () => {
    const next = steps[Math.min(activeStepIndex + 1, steps.length - 1)];
    setCurrentStep(next.id);
  };

  const goToPreviousStep = () => {
    const previous = steps[Math.max(activeStepIndex - 1, 0)];
    setCurrentStep(previous.id);
  };

  const handleLoadProviderUsers = async (integrationId: string) => {
    if (integrationId === "google") {
      const result = await fetchGoogleUsers({ force: true });
      if ("error" in result && result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Utilisateurs Google charges");
      return;
    }

    if (integrationId === "microsoft") {
      const result = await fetchMicrosoftUsers();
      if ("error" in result && result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Utilisateurs Microsoft charges");
      return;
    }

    if (integrationId === "onoff") {
      const result = await fetchOnOffMembers();
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Membres OnOff charges");
    }
  };

  const handlePrepareRun = async () => {
    if (mode === "offboarding" && !selectedOffboardingUser) {
      toast.error("Selectionne d'abord un utilisateur existant a offboarder.");
      return;
    }

    if (!targetEmail) {
      toast.error("Ajoute au moins un email collaborateur avant de preparer le run.");
      return;
    }

    if (mode === "offboarding" && !offboardingConfirmed) {
      toast.error("Confirme l'offboarding avant de preparer le run.");
      return;
    }

    if (mode === "offboarding" && offboardingAccountIssues.length > 0) {
      toast.error("Un outil executable n'a pas de compte integration selectionne.");
      return;
    }

    const result = await prepareLifecycleRequest({
      mode,
      employee,
      tools: selectedTools.map((integration) => {
        const lifecycle = getLifecycleCapability(integration, mode);
        const readiness = getExecutionReadiness(integration, mode);
        const matchedProviderUser = getProviderUsers(integration.id).find(
          (providerUser) => providerUser.id === matchedProviderUsers[integration.id],
        );
        const isMissingOffboardingAccount =
          mode === "offboarding" &&
          executableIntegrations.has(integration.id) &&
          !matchedProviderUser;
        const isExecutable = readiness.label === "Executable" && !isMissingOffboardingAccount;

        return {
          integrationId: integration.id,
          integrationName: integration.name,
          capabilityKey: lifecycle.capability,
          capabilityStatus: lifecycle.status ?? "unavailable",
          actionLabel: getActionLabel(mode, integration),
          isExecutable,
          executionDetail: isMissingOffboardingAccount
            ? "Execution bloquee: aucun compte integration exact n'a ete selectionne pour cet outil."
            : readiness.detail,
          metadata: {
            category: integration.category,
            connection: integration.connection,
            priority: integration.priority,
            providerUserId: matchedProviderUser?.id ?? null,
            providerUserEmail: matchedProviderUser?.email ?? null,
            providerUserName: matchedProviderUser?.name ?? null,
            offboardingSemantics: getOffboardingSemantics(integration),
          },
        };
      }),
    });

    if (result.success) {
      toast.success(result.isLocal ? "Run enregistre localement" : "Run enregistre dans Supabase");
      setCurrentStep("results");
      navigate(`/dashboard/lifecycle/${result.run.id}`, { replace: true });
      return;
    }

    toast.error(result.error);
  };

  const handleExecuteRun = async () => {
    if (!latestRun) {
      return;
    }

    const result = await executeLifecycleRun({ run: latestRun });

    if (result.success) {
      if (result.run.status === "completed") {
        toast.success("Execution reelle terminee");
        return;
      }

      if (result.run.status === "failed") {
        toast.error("Execution terminee avec des erreurs");
        return;
      }

      toast.warning("Execution bloquee: connexion ou donnees integration manquantes");
      return;
    }

    toast.error(result.error);
  };

  const handleUpdateToolStatus = async (
    toolId: string,
    status: "succeeded" | "skipped" | "manual_required" | "failed",
  ) => {
    if (!latestRun) {
      return;
    }

    const result = await updateLifecycleToolStatus({
      run: latestRun,
      toolId,
      status,
      detail: toolResolutionNotes[toolId]?.trim() || undefined,
    });

    if (!result.success) {
      toast.error(result.error);
      return;
    }

    if (status === "succeeded") {
      setToolResolutionNotes((current) => ({ ...current, [toolId]: "" }));
      toast.success("Suivi manuel marque comme termine");
      return;
    }

    if (status === "skipped") {
      setToolResolutionNotes((current) => ({ ...current, [toolId]: "" }));
      toast.warning("Action ignoree dans le run");
      return;
    }

    setToolResolutionNotes((current) => ({ ...current, [toolId]: "" }));
    toast.success("Statut du suivi mis a jour");
  };

  const handleRetryTool = async (toolId: string) => {
    if (!latestRun) {
      return;
    }

    const result = await retryLifecycleTool({
      run: latestRun,
      toolId,
      detail: toolResolutionNotes[toolId]?.trim() || undefined,
    });

    if (!result.success) {
      toast.error(result.error);
      return;
    }

    setToolResolutionNotes((current) => ({ ...current, [toolId]: "" }));

    const retriedTool = result.run.tools.find((tool) => tool.id === toolId);
    if (retriedTool?.executionStatus === "succeeded") {
      toast.success("Retry termine avec succes");
      return;
    }

    if (retriedTool?.executionStatus === "failed") {
      toast.error("Retry termine avec une erreur");
      return;
    }

    toast.warning("Retry bloque: verifie la session ou l'integration");
  };

  return (
    <DashboardLayout>
      <div className="p-8">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
        >
          <div>
            <h1 className="font-display text-display-md text-foreground">Cycle de vie</h1>
            <p className="mt-1 text-body-md text-muted-foreground">
              Preparez les arrivees et departs collaborateurs avec une revue par outil.
            </p>
          </div>
          <div className="inline-flex w-full rounded-lg border border-border bg-muted p-1 sm:w-auto">
            <button
              type="button"
              onClick={() => setMode("onboarding")}
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors sm:flex-none",
                mode === "onboarding" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground",
              )}
            >
              <UserPlus className="h-4 w-4" />
              Onboarding
            </button>
            <button
              type="button"
              onClick={() => setMode("offboarding")}
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors sm:flex-none",
                mode === "offboarding" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground",
              )}
            >
              <UserMinus className="h-4 w-4" />
              Offboarding
            </button>
          </div>
        </motion.div>

        <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard
            title="Outils selectionnes"
            value={selectedTools.length}
            subtitle="pour ce run"
            icon={ClipboardCheck}
            variant="primary"
          />
          <StatsCard
            title="Executables"
            value={executableCount}
            subtitle="Google/Microsoft aujourd'hui"
            icon={CheckCircle2}
            variant="success"
          />
          <StatsCard
            title="Suivi manuel"
            value={manualCount}
            subtitle="partiel ou planifie"
            icon={AlertTriangle}
            variant="warning"
          />
          <StatsCard
            title="Controle"
            value="Revue"
            subtitle="avant toute action"
            icon={ShieldCheck}
          />
        </div>

        <div className="mb-6 grid gap-3 md:grid-cols-4">
          {steps.map((step, index) => {
            const isActive = step.id === currentStep;
            const isComplete = index < activeStepIndex;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setCurrentStep(step.id)}
                className={cn(
                  "flex h-12 items-center gap-3 rounded-lg border px-4 text-left text-sm transition-colors",
                  isActive
                    ? "border-primary bg-primary/5 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-muted/50",
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    isActive || isComplete ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                  )}
                >
                  {isComplete ? <CheckCircle2 className="h-3.5 w-3.5" /> : index + 1}
                </span>
                <span className="truncate font-medium">{step.label}</span>
              </button>
            );
          })}
        </div>

        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 rounded-lg border border-border bg-card p-5 shadow-card"
        >
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-foreground">Historique des runs</h2>
              <p className="text-sm text-muted-foreground">
                Les runs prepares restent disponibles localement tant que Supabase n'est pas branche.
              </p>
            </div>
            <Select value={historyModeFilter} onValueChange={(value) => setHistoryModeFilter(value as HistoryModeFilter)}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les modes</SelectItem>
                <SelectItem value="onboarding">Onboarding</SelectItem>
                <SelectItem value="offboarding">Offboarding</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {filteredRunHistory.length > 0 ? (
            <div className="overflow-hidden rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Collaborateur</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead>Outils</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="w-24" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRunHistory.slice(0, 6).map((run) => (
                    <TableRow key={run.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium text-foreground">{run.targetName}</p>
                          <p className="text-xs text-muted-foreground">{run.targetEmail}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            run.mode === "offboarding"
                              ? "border-destructive/20 bg-destructive/5 text-destructive"
                              : "border-success/20 bg-success/10 text-success"
                          }
                        >
                          {run.mode === "onboarding" ? "Onboarding" : "Offboarding"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {run.executableToolCount}/{run.selectedToolCount} executable
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="border-primary/20 bg-primary/5 text-primary">
                          {runStatusLabel[run.status] ?? run.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(run.createdAt).toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            selectLifecycleRun(run);
                            setCurrentStep("results");
                            navigate(`/dashboard/lifecycle/${run.id}`);
                          }}
                        >
                          Ouvrir
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">
              Aucun run local pour ce filtre.
            </div>
          )}
        </motion.section>

        {currentStep === "details" && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-lg border border-border bg-card p-6 shadow-card"
          >
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold text-foreground">
                  {mode === "offboarding" ? "Utilisateur a offboarder" : "Informations collaborateur"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {mode === "offboarding"
                    ? "Selectionne un compte existant depuis les integrations connectees."
                    : "Ces champs alimenteront la revue et les futures executions."}
                </p>
              </div>
            </div>

            {mode === "offboarding" && (
              <div className="mb-6 rounded-lg border border-border bg-muted/30 p-4">
                <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Utilisateurs disponibles</h3>
                    <p className="text-sm text-muted-foreground">
                      Charge les annuaires connectes, puis choisis l'utilisateur. Les outils seront filtres automatiquement.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!isGoogleConnected || isLoadingGoogleUsers}
                      onClick={() => handleLoadProviderUsers("google")}
                    >
                      {isLoadingGoogleUsers && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Charger Google
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!isMicrosoftConnected || isLoadingMicrosoftUsers}
                      onClick={() => handleLoadProviderUsers("microsoft")}
                    >
                      {isLoadingMicrosoftUsers && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Charger Microsoft
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!hasOnOffToken || isLoadingOnOffMembers}
                      onClick={() => handleLoadProviderUsers("onoff")}
                    >
                      {isLoadingOnOffMembers && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Charger OnOff
                    </Button>
                  </div>
                </div>

                {!isGoogleConnected && !isMicrosoftConnected && !hasOnOffToken && (
                  <p className="mb-4 rounded-md border border-warning/20 bg-warning/10 p-3 text-sm text-warning">
                    Connecte Google Workspace, Microsoft 365 ou OnOff Business dans Integrations pour selectionner des utilisateurs reels.
                  </p>
                )}

                {offboardingDirectoryUsers.length > 0 ? (
                  <div className="overflow-hidden rounded-lg border border-border bg-background">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Utilisateur</TableHead>
                          <TableHead>Comptes detectes</TableHead>
                          <TableHead className="w-28" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {offboardingDirectoryUsers.map((directoryUser) => (
                          <TableRow key={directoryUser.key}>
                            <TableCell>
                              <div>
                                <p className="font-medium text-foreground">{directoryUser.name}</p>
                                <p className="text-xs text-muted-foreground">{directoryUser.email}</p>
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-2">
                                {Object.keys(directoryUser.accounts).map((integrationId) => (
                                  <Badge key={integrationId} variant="outline" className="border-border bg-muted/40 text-muted-foreground">
                                    {getIntegrationName(integrationId)}
                                  </Badge>
                                ))}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Button
                                type="button"
                                variant={selectedOffboardingUserKey === directoryUser.key ? "default" : "outline"}
                                size="sm"
                                onClick={() => setSelectedOffboardingUserKey(directoryUser.key)}
                              >
                                {selectedOffboardingUserKey === directoryUser.key ? "Choisi" : "Choisir"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">
                    Aucun utilisateur charge depuis les integrations connectees.
                  </div>
                )}
              </div>
            )}

            {mode === "onboarding" && (
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="firstName">Prenom</Label>
                  <Input
                    id="firstName"
                    value={employee.firstName}
                    onChange={(event) => updateEmployee("firstName", event.target.value)}
                    placeholder="Jean"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lastName">Nom</Label>
                  <Input
                    id="lastName"
                    value={employee.lastName}
                    onChange={(event) => updateEmployee("lastName", event.target.value)}
                    placeholder="Dupont"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role">Role</Label>
                  <Input
                    id="role"
                    value={employee.role}
                    onChange={(event) => updateEmployee("role", event.target.value)}
                    placeholder="Account Executive"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="personalEmail">Email personnel</Label>
                  <Input
                    id="personalEmail"
                    type="email"
                    value={employee.personalEmail}
                    onChange={(event) => updateEmployee("personalEmail", event.target.value)}
                    placeholder="jean.dupont@gmail.com"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="workEmail">Email professionnel</Label>
                  <Input
                    id="workEmail"
                    type="email"
                    value={employee.workEmail}
                    onChange={(event) => updateEmployee("workEmail", event.target.value)}
                    placeholder="jean.dupont@entreprise.com"
                  />
                </div>
              </div>
            )}

            <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="effectiveDate">{mode === "onboarding" ? "Date d'arrivee" : "Date de depart"}</Label>
                <Input
                  id="effectiveDate"
                  type="date"
                  value={employee.effectiveDate}
                  onChange={(event) => updateEmployee("effectiveDate", event.target.value)}
                />
              </div>
              <div className="space-y-2 md:col-span-2 xl:col-span-1">
                <Label>Equipe</Label>
                <Select value={employee.teamId} onValueChange={(value) => updateEmployee("teamId", value)}>
                  <SelectTrigger disabled={isTeamsLoading}>
                    <SelectValue placeholder={isTeamsLoading ? "Chargement..." : "Choisir une equipe"} />
                  </SelectTrigger>
                  <SelectContent>
                    {teams.map((team) => (
                      <SelectItem key={team.id} value={team.id}>
                        {team.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </motion.section>
        )}

        {currentStep === "tools" && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-lg border border-border bg-card p-6 shadow-card"
          >
            <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-foreground">Selection des outils</h2>
                <p className="text-sm text-muted-foreground">
                  Les statuts viennent du catalogue d'integrations actuel du repo.
                </p>
              </div>
              <Badge variant="outline" className="w-fit border-border text-muted-foreground">
                {selectedTools.length} selectionne{selectedTools.length > 1 ? "s" : ""}
              </Badge>
            </div>

            {visibleCatalog.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12" />
                    <TableHead>Outil</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Capacite</TableHead>
                    <TableHead>Execution</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleCatalog.map((integration) => {
                    const lifecycle = getLifecycleCapability(integration, mode);
                    const readiness = getExecutionReadiness(integration, mode);
                    return (
                      <TableRow key={integration.id}>
                        <TableCell>
                          <Checkbox
                            checked={selectedToolIds.includes(integration.id)}
                            onCheckedChange={(checked) => toggleTool(integration.id, checked === true)}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <ToolLogo name={integration.name} size="sm" />
                            <div>
                              <p className="font-medium text-foreground">{integration.name}</p>
                              <p className="text-xs text-muted-foreground">{integration.category}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {getActionLabel(mode, integration)}
                        </TableCell>
                        <TableCell>
                          {lifecycle.status ? (
                            <Badge variant="outline" className={statusClass[lifecycle.status]}>
                              {CAPABILITY_LABELS[lifecycle.capability] ?? "Lifecycle"}: {statusLabel[lifecycle.status]}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="border-border bg-muted/40 text-muted-foreground">
                              Non disponible
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={readiness.className}>
                            {readiness.label}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <div className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">
                {mode === "offboarding"
                  ? "Selectionne d'abord un utilisateur existant. Les outils apparaitront seulement s'il a un compte detecte."
                  : "Aucun outil disponible."}
              </div>
            )}
          </motion.section>
        )}

        {currentStep === "review" && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-lg border border-border bg-card p-6 shadow-card"
          >
            <div className="mb-5">
              <h2 className="font-display text-lg font-semibold text-foreground">Revue avant execution</h2>
              <p className="text-sm text-muted-foreground">
                Cette premiere version prepare le run et signale clairement ce qui est executable.
              </p>
            </div>

            {mode === "offboarding" && (
              <div className="mb-5 flex gap-3 rounded-lg border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="space-y-3">
                  <p>
                    L'offboarding peut retirer des acces. Stack-T preparera le run et preferera suspendre/desactiver
                    avant toute suppression definitive quand l'integration le permet.
                  </p>
                  <div className="flex items-start gap-3 rounded-md border border-destructive/20 bg-background/80 p-3 text-foreground">
                    <Checkbox
                      id="offboarding-confirmation"
                      checked={offboardingConfirmed}
                      onCheckedChange={(checked) => setOffboardingConfirmed(checked === true)}
                      className="mt-0.5"
                    />
                    <Label htmlFor="offboarding-confirmation" className="text-sm font-medium leading-relaxed">
                      Je confirme que ce run est un offboarding pour {targetEmail || "ce collaborateur"} et que les
                      acces selectionnes doivent etre prepares pour retrait.
                    </Label>
                  </div>
                </div>
              </div>
            )}

            {mode === "offboarding" && offboardingAccountIssues.length > 0 && (
              <div className="mb-5 rounded-lg border border-warning/20 bg-warning/10 p-4 text-sm text-warning">
                <p className="font-medium">Compte integration manquant</p>
                <p className="mt-1">
                  {offboardingAccountIssues.map((integration) => integration.name).join(", ")} ne peut pas etre execute
                  tant qu'un compte fournisseur exact n'est pas selectionne.
                </p>
              </div>
            )}

            <div className="mb-6 grid gap-4 lg:grid-cols-3">
              <div className="rounded-lg border border-border p-4">
                <p className="text-xs font-medium uppercase text-muted-foreground">Collaborateur</p>
                <p className="mt-2 font-semibold text-foreground">
                  {[employee.firstName, employee.lastName].filter(Boolean).join(" ") || "Non renseigne"}
                </p>
                <p className="text-sm text-muted-foreground">{employee.workEmail || employee.personalEmail || "Email manquant"}</p>
              </div>
              <div className="rounded-lg border border-border p-4">
                <p className="text-xs font-medium uppercase text-muted-foreground">Mode</p>
                <p className="mt-2 font-semibold text-foreground">
                  {mode === "onboarding" ? "Onboarding" : "Offboarding"}
                </p>
                <p className="text-sm text-muted-foreground">{employee.effectiveDate || "Date non renseignee"}</p>
              </div>
              <div className="rounded-lg border border-border p-4">
                <p className="text-xs font-medium uppercase text-muted-foreground">Couverture</p>
                <p className="mt-2 font-semibold text-foreground">
                  {executableCount}/{selectedTools.length} executable{executableCount > 1 ? "s" : ""}
                </p>
                <p className="text-sm text-muted-foreground">{manualCount} suivi manuel ou partiel</p>
              </div>
            </div>

            <div className="space-y-3">
              {selectedTools.map((integration) => {
                const readiness = getExecutionReadiness(integration, mode);
                const selectedProviderUserId = matchedProviderUsers[integration.id];
                const selectedProviderUser = getProviderUsers(integration.id).find(
                  (providerUser) => providerUser.id === selectedProviderUserId,
                );
                const semantics = getOffboardingSemantics(integration);
                const isMissingOffboardingAccount =
                  mode === "offboarding" &&
                  executableIntegrations.has(integration.id) &&
                  !selectedProviderUser;
                const displayedReadiness = isMissingOffboardingAccount
                  ? {
                    label: "Bloque",
                    className: "border-warning/20 bg-warning/10 text-warning",
                    detail: "Compte integration exact manquant.",
                  }
                  : readiness;
                return (
                  <div key={integration.id} className="rounded-lg border border-border p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3">
                        <ToolLogo name={integration.name} size="sm" />
                        <div>
                          <p className="font-medium text-foreground">{integration.name}</p>
                          <p className="text-sm text-muted-foreground">{displayedReadiness.detail}</p>
                        </div>
                      </div>
                      <Badge variant="outline" className={displayedReadiness.className}>
                        {displayedReadiness.label}
                      </Badge>
                    </div>

                    {mode === "offboarding" && (
                      <div className="mt-4 grid gap-3 rounded-md border border-border bg-muted/30 p-3 md:grid-cols-2">
                        <div>
                          <p className="text-sm font-medium text-foreground">Compte cible</p>
                          {selectedProviderUser ? (
                            <div className="mt-1 space-y-1 text-sm text-muted-foreground">
                              <p>{selectedProviderUser.name}</p>
                              <p>{selectedProviderUser.email}</p>
                              <p className="font-mono text-xs">ID: {selectedProviderUser.id}</p>
                            </div>
                          ) : (
                            <p className="mt-1 text-sm text-warning">
                              Aucun compte exact selectionne pour {integration.name}.
                            </p>
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">Action prevue</p>
                          <p className="mt-1 text-sm text-muted-foreground">{semantics.label}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{semantics.detail}</p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.section>
        )}

        {currentStep === "results" && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-lg border border-border bg-card p-6 shadow-card"
          >
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Play className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold text-foreground">Resultats du run</h2>
                <p className="text-sm text-muted-foreground">
                  Le run prepare est maintenant conserve avec un statut par outil et un journal d'audit.
                </p>
              </div>
            </div>

            {latestRun && (
              <div className="mb-5 grid gap-4 lg:grid-cols-4">
                <div className="rounded-lg border border-border p-4">
                  <p className="text-xs font-medium uppercase text-muted-foreground">Run</p>
                  <p className="mt-2 truncate font-mono text-sm text-foreground">{latestRun.id}</p>
                </div>
                <div className="rounded-lg border border-border p-4">
                  <p className="text-xs font-medium uppercase text-muted-foreground">Collaborateur</p>
                  <p className="mt-2 font-semibold text-foreground">{latestRun.targetName}</p>
                  <p className="text-sm text-muted-foreground">{latestRun.targetEmail}</p>
                </div>
                <div className="rounded-lg border border-border p-4">
                  <p className="text-xs font-medium uppercase text-muted-foreground">Statut</p>
                  <p className="mt-2 font-semibold text-foreground">{runStatusLabel[latestRun.status] ?? latestRun.status}</p>
                  <p className="text-sm text-muted-foreground">{new Date(latestRun.createdAt).toLocaleString()}</p>
                </div>
                <div className="rounded-lg border border-border p-4">
                  <p className="text-xs font-medium uppercase text-muted-foreground">Couverture</p>
                  <p className="mt-2 font-semibold text-foreground">
                    {latestRun.executableToolCount}/{latestRun.selectedToolCount} executable
                  </p>
                  <p className="text-sm text-muted-foreground">{latestRun.manualToolCount} manuel ou partiel</p>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {(latestRun?.tools ?? selectedTools.map((integration) => {
                const readiness = getExecutionReadiness(integration, mode);
                return {
                  id: integration.id,
                  integrationId: integration.id,
                  integrationName: integration.name,
                  isExecutable: readiness.label === "Executable",
                  executionStatus: readiness.label === "Executable" ? "prepared" : "manual_required",
                  executionDetail: readiness.detail,
                };
              })).map((tool) => {
                const isExecutable = tool.isExecutable;
                const executionStatus = tool.executionStatus as LifecycleExecutionStatus;
                const canResolveManually =
                  latestRun &&
                  executionStatus !== "succeeded" &&
                  executionStatus !== "running" &&
                  executionStatus !== "skipped";
                const canRetry =
                  latestRun &&
                  isExecutable &&
                  (executionStatus === "failed" || executionStatus === "blocked");
                return (
                  <div key={tool.id} className="rounded-lg border border-border p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex items-center gap-3">
                        {isExecutable ? (
                          <CheckCircle2 className="h-5 w-5 text-success" />
                        ) : (
                          <Loader2 className="h-5 w-5 text-muted-foreground" />
                        )}
                        <div>
                          <p className="font-medium text-foreground">{tool.integrationName}</p>
                          <p className="text-sm text-muted-foreground">
                            {tool.executionDetail || (isExecutable ? "Pret a brancher sur le backend existant." : "A traiter en suivi manuel ou prochain connecteur.")}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className={executionStatusClass[executionStatus] ?? executionStatusClass.prepared}
                        >
                          {executionStatusLabel[executionStatus] ?? tool.executionStatus}
                        </Badge>
                        {canRetry && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPreparing}
                            onClick={() => handleRetryTool(tool.id)}
                          >
                            <RotateCcw className="h-4 w-4" />
                            Reessayer
                          </Button>
                        )}
                        {canResolveManually && (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isPreparing}
                              onClick={() => handleUpdateToolStatus(tool.id, "succeeded")}
                            >
                              Marquer fait
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isPreparing}
                              onClick={() => handleUpdateToolStatus(tool.id, "skipped")}
                            >
                              Ignorer
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                    {(canResolveManually || canRetry) && (
                      <div className="mt-3">
                        <Label htmlFor={`tool-note-${tool.id}`} className="text-xs text-muted-foreground">
                          Note d'audit optionnelle
                        </Label>
                        <Textarea
                          id={`tool-note-${tool.id}`}
                          value={toolResolutionNotes[tool.id] ?? ""}
                          onChange={(event) => setToolResolutionNotes((current) => ({
                            ...current,
                            [tool.id]: event.target.value,
                          }))}
                          placeholder="Ex: licence retiree dans HubSpot, ticket IT-123, retry apres reconnexion OAuth..."
                          className="mt-1 min-h-20"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {latestRun && (
              <div className="mt-6 rounded-lg border border-border p-4">
                <div className="mb-3 flex items-center gap-2">
                  <Database className="h-4 w-4 text-muted-foreground" />
                  <h3 className="text-sm font-semibold text-foreground">Journal d'audit</h3>
                </div>
                <div className="space-y-2">
                  {latestRun.events.map((event) => (
                    <div key={event.id} className="flex items-start gap-3 text-sm">
                      <span
                        className={cn(
                          "mt-1 h-2 w-2 rounded-full",
                          event.status === "success" && "bg-success",
                          event.status === "warning" && "bg-warning",
                          event.status === "error" && "bg-destructive",
                          event.status === "info" && "bg-primary",
                        )}
                      />
                      <div>
                        <p className="text-foreground">{event.message}</p>
                        <p className="text-xs text-muted-foreground">{new Date(event.createdAt).toLocaleString()}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {latestRun && (
              <div className="mt-6 rounded-lg border border-primary/20 bg-primary/5 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Execution reelle</h3>
                    <p className="text-sm text-muted-foreground">
                      Stack-T appelle uniquement les Edge Functions existantes avec une vraie session et un token provider.
                    </p>
                  </div>
                  <Button
                    onClick={handleExecuteRun}
                    disabled={isPreparing || latestRun.status === "running" || latestRun.status === "completed"}
                  >
                    {isPreparing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Executer actions reelles
                  </Button>
                </div>
              </div>
            )}
          </motion.section>
        )}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Button variant="outline" onClick={goToPreviousStep} disabled={activeStepIndex === 0}>
            Retour
          </Button>
          <div className="flex gap-3">
            {currentStep !== "results" ? (
              <Button
                onClick={currentStep === "review" ? handlePrepareRun : goToNextStep}
                disabled={(currentStep === "tools" && !canReview) || (currentStep === "review" && (!canPrepareRun || isPreparing))}
              >
                {currentStep === "review" && isPreparing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {currentStep === "review" ? "Preparer le run" : "Continuer"}
              </Button>
            ) : (
              <Button
                variant="soft"
                onClick={() => {
                  setCurrentStep("details");
                  navigate("/dashboard/lifecycle");
                }}
              >
                Nouveau run
              </Button>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
