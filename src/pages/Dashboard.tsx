import { motion } from "framer-motion";
import { Search, Filter, Plus, LayoutGrid, Plug, CreditCard, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { ToolCard, Tool } from "@/components/tools/ToolCard";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RequestToolModal } from "@/components/modals/RequestToolModal";
import { ToolDetailsModal } from "@/components/modals/ToolDetailsModal";
import { AccessRequestModal } from "@/components/modals/AccessRequestModal";
import { useGoogleAuth } from "@/hooks/useGoogleAuth";
import { useMicrosoftAuth } from "@/hooks/useMicrosoftAuth";
import { useSlackAuth } from "@/hooks/useSlackAuth";
import { useNotionAuth } from "@/hooks/useNotionAuth";
import { useHubSpotAuth } from "@/hooks/useHubSpotAuth";
import { useOnOffAuth } from "@/hooks/useOnOffAuth";
import { BillingTool, useBillingOverview } from "@/hooks/useBillingOverview";

const categories = ["Tous", "CRM", "Communication", "Productivité", "Développement", "Design", "RH"];
const TOTAL_SUPPORTED_TOOLS = 6;

function normalizeToolName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findBillingTool(billingTools: BillingTool[], ...names: string[]) {
  const normalizedNames = new Set(names.map(normalizeToolName));
  return billingTools.find((tool) => normalizedNames.has(normalizeToolName(tool.name))) ?? null;
}

function getToolSpendStats(billingTool: BillingTool | null) {
  if (!billingTool) {
    return [{
      label: "Coût",
      value: "Non suivi",
    }];
  }

  return [
    {
      label: "Coût mensuel",
      value: `€${billingTool.monthlyCost.toLocaleString()}`,
    },
    {
      label: "Source",
      value: billingTool.dataSource,
    },
  ];
}

export default function Dashboard() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Tous");
  const [requestToolOpen, setRequestToolOpen] = useState(false);
  const [selectedTool, setSelectedTool] = useState<Tool | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [accessRequestOpen, setAccessRequestOpen] = useState(false);
  const [pendingToolIds, setPendingToolIds] = useState<string[]>([]);

  const {
    fetchGoogleUsers,
    googleUsers,
    licenseInfo: googleLicenseInfo,
    isConnected: isGoogleConnected,
  } = useGoogleAuth();
  const { isConnected: isMicrosoftConnected } = useMicrosoftAuth();
  const { hasToken: isSlackConnected } = useSlackAuth();
  const { hasToken: isNotionConnected } = useNotionAuth();
  const { hasToken: isHubSpotConnected, hubspotUsers } = useHubSpotAuth();
  const {
    hasToken: isOnOffConnected,
    fetchOnOffMembers,
    members: onoffMembers,
    workspaceInfo: onoffWorkspaceInfo,
  } = useOnOffAuth();
  const {
    tools: billingTools,
    summary: billingSummary,
    error: billingError,
  } = useBillingOverview();

  useEffect(() => {
    if (!isGoogleConnected) {
      return;
    }

    void fetchGoogleUsers();
  }, [isGoogleConnected, fetchGoogleUsers]);

  useEffect(() => {
    if (!isOnOffConnected) {
      return;
    }

    void fetchOnOffMembers();
  }, [isOnOffConnected, fetchOnOffMembers]);

  const googleSeats = googleLicenseInfo?.totalUsers ?? googleUsers.length;
  const googleUsedSeats = googleLicenseInfo?.usedLicenses ?? googleUsers.length;
  const onoffMembersCount = onoffWorkspaceInfo?.totalMembers ?? onoffMembers.length;

  const tools = useMemo<Tool[]>(() => {
    const connectedTools: Tool[] = [];
    const googleBilling = findBillingTool(billingTools, "Google Workspace", "Google");
    const microsoftBilling = findBillingTool(billingTools, "Microsoft 365", "Microsoft");
    const slackBilling = findBillingTool(billingTools, "Slack");
    const notionBilling = findBillingTool(billingTools, "Notion");
    const hubspotBilling = findBillingTool(billingTools, "HubSpot");
    const onoffBilling = findBillingTool(billingTools, "OnOff Business", "Onoff Business", "OnOff");

    if (isGoogleConnected) {
      connectedTools.push({
        id: "google-workspace",
        name: "Google Workspace",
        description: "Suite bureautique cloud - Gmail, Drive, Calendar, Meet",
        icon: "google",
        category: "Productivité",
        status: pendingToolIds.includes("google-workspace") ? "pending" : "active",
        monthlySpend: googleBilling?.monthlyCost,
        seats: googleBilling?.totalSeats || googleSeats,
        usedSeats: googleBilling?.usedSeats || googleUsedSeats,
        stats: [
          {
            label: googleBilling ? "Licences facturées" : "Licences",
            value: `${googleBilling?.usedSeats ?? googleUsedSeats}/${googleBilling?.totalSeats ?? googleSeats}`,
          },
          ...getToolSpendStats(googleBilling).slice(0, 1),
        ],
      });
    }

    if (isMicrosoftConnected) {
      connectedTools.push({
        id: "microsoft-365",
        name: "Microsoft 365",
        description: "Suite Microsoft - Outlook, OneDrive, Teams, Office",
        icon: "microsoft",
        category: "Productivité",
        status: pendingToolIds.includes("microsoft-365") ? "pending" : "active",
        monthlySpend: microsoftBilling?.monthlyCost,
        seats: microsoftBilling?.totalSeats,
        usedSeats: microsoftBilling?.usedSeats,
        stats: [
          {
            label: microsoftBilling ? "Licences facturées" : "Connexion",
            value: microsoftBilling ? `${microsoftBilling.usedSeats}/${microsoftBilling.totalSeats}` : "Active",
          },
          ...getToolSpendStats(microsoftBilling).slice(0, 1),
        ],
      });
    }

    if (isSlackConnected) {
      connectedTools.push({
        id: "slack",
        name: "Slack",
        description: "Communication d'équipe en temps réel",
        icon: "slack",
        category: "Communication",
        status: pendingToolIds.includes("slack") ? "pending" : "active",
        monthlySpend: slackBilling?.monthlyCost,
        seats: slackBilling?.totalSeats,
        usedSeats: slackBilling?.usedSeats,
        stats: [
          {
            label: slackBilling ? "Licences facturées" : "Connexion",
            value: slackBilling ? `${slackBilling.usedSeats}/${slackBilling.totalSeats}` : "Active",
          },
          ...getToolSpendStats(slackBilling).slice(0, 1),
        ],
      });
    }

    if (isNotionConnected) {
      connectedTools.push({
        id: "notion",
        name: "Notion",
        description: "Documentation et wiki collaboratif",
        icon: "notion",
        category: "Productivité",
        status: pendingToolIds.includes("notion") ? "pending" : "active",
        monthlySpend: notionBilling?.monthlyCost,
        seats: notionBilling?.totalSeats,
        usedSeats: notionBilling?.usedSeats,
        stats: [
          {
            label: notionBilling ? "Licences facturées" : "Connexion",
            value: notionBilling ? `${notionBilling.usedSeats}/${notionBilling.totalSeats}` : "Active",
          },
          ...getToolSpendStats(notionBilling).slice(0, 1),
        ],
      });
    }

    if (isHubSpotConnected) {
      connectedTools.push({
        id: "hubspot",
        name: "HubSpot",
        description: "CRM et marketing automation",
        icon: "hubspot",
        category: "CRM",
        status: pendingToolIds.includes("hubspot") ? "pending" : "active",
        monthlySpend: hubspotBilling?.monthlyCost,
        seats: hubspotBilling?.totalSeats || hubspotUsers?.length || 0,
        usedSeats: hubspotBilling?.usedSeats || hubspotUsers?.filter((user) => user.isActive).length || 0,
        stats: [
          {
            label: hubspotBilling ? "Licences facturées" : "Utilisateurs",
            value: hubspotBilling
              ? `${hubspotBilling.usedSeats}/${hubspotBilling.totalSeats}`
              : `${hubspotUsers?.length || 0}`,
          },
          ...getToolSpendStats(hubspotBilling).slice(0, 1),
        ],
      });
    }

    if (isOnOffConnected) {
      connectedTools.push({
        id: "onoff",
        name: "OnOff Business",
        description: "Téléphonie cloud professionnelle",
        icon: "onoff",
        category: "Communication",
        status: pendingToolIds.includes("onoff") ? "pending" : "active",
        monthlySpend: onoffBilling?.monthlyCost,
        seats: onoffBilling?.totalSeats,
        usedSeats: onoffBilling?.usedSeats,
        stats: [
          {
            label: onoffBilling ? "Licences facturées" : "Membres",
            value: onoffBilling ? `${onoffBilling.usedSeats}/${onoffBilling.totalSeats}` : `${onoffMembersCount}`,
          },
          ...getToolSpendStats(onoffBilling).slice(0, 1),
        ],
      });
    }

    return connectedTools;
  }, [
    googleSeats,
    googleUsedSeats,
    billingTools,
    hubspotUsers,
    isGoogleConnected,
    isHubSpotConnected,
    isMicrosoftConnected,
    isNotionConnected,
    isOnOffConnected,
    isSlackConnected,
    pendingToolIds,
    onoffMembersCount,
  ]);

  const filteredTools = tools.filter((tool) => {
    const matchesSearch = tool.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tool.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === "Tous" || tool.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const activeTools = tools.filter(t => t.status === "active");
  const connectedIntegrations = tools.length;
  const totalSpend = billingSummary.monthlySpend;
  const hasBillingData = billingTools.length > 0;
  const totalSeats = activeTools.reduce((sum, t) => sum + (t.seats || 0), 0);
  const usedSeats = activeTools.reduce((sum, t) => sum + (t.usedSeats || 0), 0);

  return (
    <DashboardLayout>
      <div className="p-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="font-display text-display-md text-foreground">Bibliothèque</h1>
          <p className="mt-1 text-body-md text-muted-foreground">
            Gérez vos outils SaaS et demandez de nouveaux accès
          </p>
        </motion.div>

        {billingError && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 rounded-lg border border-warning/20 bg-warning/10 p-4 text-sm text-warning"
          >
            {billingError}
          </motion.div>
        )}

        {/* Stats */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <StatsCard
            title="Outils actifs"
            value={activeTools.length}
            subtitle={`sur ${TOTAL_SUPPORTED_TOOLS} disponibles`}
            icon={Plug}
            variant="primary"
          />
          <StatsCard
            title="Dépenses mensuelles"
            value={hasBillingData ? `€${totalSpend.toLocaleString()}` : "Non suivi"}
            subtitle={hasBillingData ? "Depuis les données Finance" : "Connectez Supabase ou ajoutez des coûts"}
            icon={CreditCard}
            variant={hasBillingData ? "default" : "warning"}
          />
          <StatsCard
            title="Licences utilisées"
            value={totalSeats > 0 ? `${usedSeats}/${totalSeats}` : "0"}
            subtitle={totalSeats > 0 ? `${Math.round((usedSeats / totalSeats) * 100)}% d'utilisation` : "Aucune licence"}
            icon={Users}
            variant="success"
          />
          <StatsCard
            title="Intégrations"
            value={connectedIntegrations}
            subtitle="connectées"
            icon={LayoutGrid}
          />
        </motion.div>

        {/* Filters */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-1 gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Rechercher un outil..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <Button variant="outline" size="default">
              <Filter className="h-4 w-4" />
              Filtres
            </Button>
          </div>
          <Button variant="hero" size="lg" onClick={() => setRequestToolOpen(true)}>
            <Plus className="h-4 w-4" />
            Demander un outil
          </Button>
        </motion.div>

        {/* Category tabs */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="mb-6 flex gap-2 overflow-x-auto pb-2"
        >
          {categories.map((category) => (
            <Button
              key={category}
              variant={selectedCategory === category ? "default" : "ghost"}
              size="sm"
              onClick={() => setSelectedCategory(category)}
              className="shrink-0"
            >
              {category}
            </Button>
          ))}
        </motion.div>

        {/* Tools grid */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {filteredTools.map((tool, index) => (
            <motion.div
              key={tool.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 * index }}
              className="h-full"
            >
              <ToolCard
                tool={tool}
                onRequestAccess={(id) => {
                  const t = tools.find(t => t.id === id);
                  if (t) {
                    setSelectedTool(t);
                    setAccessRequestOpen(true);
                  }
                }}
                onOpenTool={(id) => {
                  const t = tools.find(t => t.id === id);
                  if (t) {
                    setSelectedTool(t);
                    setDetailsOpen(true);
                  }
                }}
              />
            </motion.div>
          ))}
        </motion.div>

        {filteredTools.length === 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center justify-center py-16 text-center"
          >
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
              <Search className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="font-display text-lg font-semibold text-foreground">
              Aucun outil trouvé
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Essayez de modifier vos critères de recherche
            </p>
          </motion.div>
        )}
      </div>

      <RequestToolModal open={requestToolOpen} onOpenChange={setRequestToolOpen} />
      <ToolDetailsModal
        tool={selectedTool}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        onRequestAccess={(id) => {
          setDetailsOpen(false);
          const t = tools.find(t => t.id === id);
          if (t) {
            setSelectedTool(t);
            setAccessRequestOpen(true);
          }
        }}
      />
      <AccessRequestModal
        tool={selectedTool}
        open={accessRequestOpen}
        onOpenChange={setAccessRequestOpen}
        onRequestCreated={(toolId) => {
          setPendingToolIds((current) => current.includes(toolId) ? current : [...current, toolId]);
        }}
      />
    </DashboardLayout>
  );
}
