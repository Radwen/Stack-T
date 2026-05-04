import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  AlertTriangle,
  BarChart3,
  CreditCard,
  Lightbulb,
  Pencil,
  Plus,
  RefreshCw,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BillingTool, BillingToolInput, useBillingOverview } from "@/hooks/useBillingOverview";
import { validateBillingToolInput } from "@/lib/billingCalculations";
import { toast } from "sonner";

const COLORS = ["#0f766e", "#2563eb", "#f59e0b", "#8b5cf6", "#dc2626", "#0891b2"];
const UNCATEGORIZED_TEAM_VALUE = "__none__";
const DEFAULT_FORM: BillingToolInput = {
  name: "",
  category: "Productivite",
  monthlyCost: 0,
  totalSeats: 0,
  usedSeats: 0,
  renewalDate: "",
  ownerEmail: "",
  teamId: "",
  linkedContractId: "",
  costAllocationPercent: 100,
};

function formatCurrency(value: number) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatPercent(value: number) {
  return `${Number.isFinite(value) ? value : 0}%`;
}

function EmptyPanel({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center">
      <BarChart3 className="mb-3 h-8 w-8 text-muted-foreground" />
      <h4 className="font-medium text-foreground">{title}</h4>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{detail}</p>
    </div>
  );
}

function formatRenewalLabel(daysUntilRenewal: number | null) {
  if (daysUntilRenewal === null) {
    return "Non renseigne";
  }

  if (daysUntilRenewal < 0) {
    return `${Math.abs(daysUntilRenewal)}j en retard`;
  }

  if (daysUntilRenewal === 0) {
    return "Aujourd'hui";
  }

  return `Dans ${daysUntilRenewal}j`;
}

function renewalBadgeClass(window: BillingTool["renewalWindow"]) {
  if (window === "overdue" || window === "30") {
    return "border-destructive/20 bg-destructive/10 text-destructive";
  }

  if (window === "60" || window === "90") {
    return "border-warning/20 bg-warning/10 text-warning";
  }

  return "bg-muted/40 text-muted-foreground";
}

function renewalSourceLabel(source: BillingTool["renewalDateSource"]) {
  const labels: Record<BillingTool["renewalDateSource"], string> = {
    manual: "manuel",
    contract: "contrat",
    conflict: "conflit",
    missing: "manquant",
  };

  return labels[source];
}

function renewalSourceClass(source: BillingTool["renewalDateSource"]) {
  if (source === "conflict") {
    return "border-destructive/20 bg-destructive/10 text-destructive";
  }

  if (source === "contract") {
    return "border-success/20 bg-success/10 text-success";
  }

  return "bg-muted/40 text-muted-foreground";
}

export default function Analytics() {
  const {
    tools,
    teams,
    contracts,
    summary,
    dataQuality,
    upcomingRenewals,
    teamSpend,
    teamSpendDrilldown,
    seatWasteRecommendations,
    isLoading,
    isSaving,
    error,
    refetch,
    saveBillingTool,
  } = useBillingOverview();
  const [billingDialogOpen, setBillingDialogOpen] = useState(false);
  const [editingTool, setEditingTool] = useState<BillingTool | null>(null);
  const [form, setForm] = useState<BillingToolInput>(DEFAULT_FORM);
  const hasBillingData = tools.length > 0;
  const spendByTool = tools
    .filter((tool) => tool.monthlyCost > 0)
    .slice(0, 8)
    .map((tool, index) => ({
      name: tool.name,
      spend: tool.monthlyCost,
      color: COLORS[index % COLORS.length],
    }));

  useEffect(() => {
    if (!billingDialogOpen) {
      setEditingTool(null);
      setForm(DEFAULT_FORM);
    }
  }, [billingDialogOpen]);

  const openCreateDialog = () => {
    setEditingTool(null);
    setForm(DEFAULT_FORM);
    setBillingDialogOpen(true);
  };

  const openEditDialog = (tool: BillingTool) => {
    setEditingTool(tool);
    setForm({
      id: tool.id,
      name: tool.name,
      category: tool.category,
      monthlyCost: tool.monthlyCost,
      totalSeats: tool.totalSeats,
      usedSeats: tool.usedSeats,
      renewalDate: tool.renewalDate ?? "",
      ownerEmail: tool.ownerEmail ?? "",
      teamId: tool.teamId ?? "",
      linkedContractId: tool.linkedContractId ?? "",
      costAllocationPercent: tool.costAllocationPercent,
    });
    setBillingDialogOpen(true);
  };

  const updateForm = (key: keyof BillingToolInput, value: string | number) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSaveBillingTool = async () => {
    const validationError = validateBillingToolInput(form);
    if (validationError) {
      toast.error(validationError);
      return;
    }

    const result = await saveBillingTool(form);

    if (!result.success) {
      toast.error(result.error);
      return;
    }

    toast.success(editingTool ? "Donnees billing mises a jour" : "Outil billing ajoute");
    setBillingDialogOpen(false);
  };

  return (
    <DashboardLayout>
      <div className="p-8">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"
        >
          <div>
            <h1 className="font-display text-display-md text-foreground">Finance</h1>
            <p className="mt-1 text-body-md text-muted-foreground">
              Suivez les depenses SaaS, les licences inutilisees et les donnees manquantes
            </p>
          </div>
          <Button variant="outline" onClick={() => void refetch()} disabled={isLoading}>
            <RefreshCw className={isLoading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            Actualiser
          </Button>
          <Button variant="default" onClick={openCreateDialog}>
            <Plus className="h-4 w-4" />
            Ajouter
          </Button>
        </motion.div>

        {error && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 rounded-lg border border-warning/20 bg-warning/10 p-4 text-sm text-warning"
          >
            {error}
          </motion.div>
        )}

        {hasBillingData && dataQuality.completeToolCount < dataQuality.totalToolCount && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 rounded-lg border border-warning/20 bg-warning/10 p-4 text-sm text-warning"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium">Donnees finance a completer</p>
                <p className="mt-1">
                  {dataQuality.completeToolCount}/{dataQuality.totalToolCount} outils ont cout, licences et renouvellement exploitables.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline" className="border-warning/20 bg-background/80 text-warning">
                  {dataQuality.missingCostCount} cout manquant
                </Badge>
                <Badge variant="outline" className="border-warning/20 bg-background/80 text-warning">
                  {dataQuality.missingSeatCount} licences manquantes
                </Badge>
                <Badge variant="outline" className="border-warning/20 bg-background/80 text-warning">
                  {dataQuality.missingRenewalCount} renouvellement manquant
                </Badge>
                {dataQuality.conflictRenewalCount > 0 && (
                  <Badge variant="outline" className="border-destructive/20 bg-background/80 text-destructive">
                    {dataQuality.conflictRenewalCount} conflit contrat
                  </Badge>
                )}
              </div>
            </div>
          </motion.div>
        )}

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <StatsCard
            title="Depenses mensuelles"
            value={formatCurrency(summary.monthlySpend)}
            subtitle={hasBillingData ? `${formatCurrency(summary.annualSpend)} par an` : "aucune donnee outil"}
            icon={CreditCard}
            variant="primary"
          />
          <StatsCard
            title="Gaspillage potentiel"
            value={formatCurrency(summary.unusedSeatWaste)}
            subtitle={`${summary.unusedSeats} licences inutilisees`}
            icon={TrendingUp}
            variant="warning"
          />
          <StatsCard
            title="Taux d'utilisation"
            value={formatPercent(summary.utilizationRate)}
            subtitle={summary.totalSeats > 0 ? `${summary.usedSeats}/${summary.totalSeats} licences` : "aucune licence"}
            icon={Users}
            variant="success"
          />
          <StatsCard
            title="Renouvellements"
            value={summary.renewalsIn90Days}
            subtitle={`${summary.renewalsIn30Days} dans 30j, ${summary.overdueRenewals} en retard`}
            icon={AlertTriangle}
          />
        </motion.div>

        <div className="grid gap-6 lg:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="rounded-xl border border-border bg-card p-6 shadow-card"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-foreground">
                Depenses par outil
              </h3>
              <Badge variant="outline" className="bg-muted/40 text-muted-foreground">
                source: tools
              </Badge>
            </div>
            {spendByTool.length > 0 ? (
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
                <div className="h-48 w-full sm:w-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={spendByTool}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={70}
                        paddingAngle={4}
                        dataKey="spend"
                      >
                        {spendByTool.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex-1 space-y-3">
                  {spendByTool.map((tool) => (
                    <div key={tool.name} className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: tool.color }} />
                        <span className="truncate text-sm font-medium text-foreground">{tool.name}</span>
                      </div>
                      <span className="shrink-0 text-sm text-muted-foreground">{formatCurrency(tool.spend)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <EmptyPanel
                title="Aucune depense outil"
                detail="Ajoutez des couts mensuels aux outils actifs pour alimenter cette vue."
              />
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="rounded-xl border border-border bg-card p-6 shadow-card"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-foreground">
                Depenses par equipe
              </h3>
              <Badge variant="outline" className="bg-muted/40 text-muted-foreground">
                allocation %
              </Badge>
            </div>
            {teamSpend.length > 0 ? (
              <div className="space-y-5">
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={teamSpend} layout="vertical" margin={{ left: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                      <XAxis type="number" stroke="#6b7280" fontSize={12} tickFormatter={(value) => formatCurrency(Number(value))} />
                      <YAxis type="category" dataKey="team" stroke="#6b7280" fontSize={12} width={110} />
                      <Tooltip
                        formatter={(value: number, name: string) => [
                          name === "spend" ? formatCurrency(value) : value,
                          name === "spend" ? "Depenses allouees" : "Licences",
                        ]}
                        contentStyle={{
                          backgroundColor: "white",
                          border: "1px solid #e5e7eb",
                          borderRadius: "8px",
                          fontSize: "14px",
                        }}
                      />
                      <Bar dataKey="spend" fill="#0f766e" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-3">
                  {teamSpendDrilldown.slice(0, 4).map((team) => (
                    <div key={team.team} className="rounded-lg border border-border p-3">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">{team.team}</p>
                          <p className="text-xs text-muted-foreground">
                            {team.toolCount} outil{team.toolCount > 1 ? "s" : ""} · {team.seats} licences allouees
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={team.isUnallocated
                            ? "border-warning/20 bg-warning/10 text-warning"
                            : "bg-muted/40 text-muted-foreground"}
                        >
                          {formatCurrency(team.spend)}
                        </Badge>
                      </div>
                      <div className="space-y-2">
                        {team.tools.slice(0, 3).map((tool) => (
                          <div key={tool.toolId} className="flex items-center justify-between gap-3 text-xs">
                            <span className="min-w-0 truncate text-foreground">{tool.toolName}</span>
                            <span className="shrink-0 text-muted-foreground">
                              {formatCurrency(tool.spend)} · {tool.allocationPercent}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <EmptyPanel
                title="Aucune equipe finance"
                detail="Ajoutez une equipe ou une allocation sur les outils billing pour suivre les depenses par equipe."
              />
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="rounded-xl border border-border bg-card p-6 shadow-card lg:col-span-2"
          >
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-lg font-semibold text-foreground">
                  Recommandations licences
                </h3>
                <p className="text-sm text-muted-foreground">
                  Actions deterministes depuis couts, licences achetees et licences assignees
                </p>
              </div>
              <Badge variant="outline" className="w-fit bg-muted/40 text-muted-foreground">
                {seatWasteRecommendations.length} signal{seatWasteRecommendations.length > 1 ? "s" : ""}
              </Badge>
            </div>
            {seatWasteRecommendations.length > 0 ? (
              <div className="grid gap-3 md:grid-cols-2">
                {seatWasteRecommendations.slice(0, 6).map((recommendation) => (
                  <div key={`${recommendation.toolId}-${recommendation.type}`} className="rounded-lg border border-border p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 gap-3">
                        <div className="mt-0.5 rounded-md bg-primary/10 p-2 text-primary">
                          <Lightbulb className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">{recommendation.toolName}</p>
                          <p className="mt-1 text-sm text-muted-foreground">{recommendation.message}</p>
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={recommendation.priority === "high"
                          ? "border-destructive/20 bg-destructive/10 text-destructive"
                          : recommendation.priority === "medium"
                            ? "border-warning/20 bg-warning/10 text-warning"
                            : "bg-muted/40 text-muted-foreground"}
                      >
                        {recommendation.priority}
                      </Badge>
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground">Gaspillage</p>
                        <p className="font-medium text-foreground">{formatCurrency(recommendation.estimatedMonthlyWaste)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Libres</p>
                        <p className="font-medium text-foreground">{recommendation.unusedSeats}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Source</p>
                        <p className="font-medium text-foreground">{recommendation.dataSource}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyPanel
                title="Aucune recommandation licence"
                detail="Les outils avec couts et licences renseignes n'ont pas de licences inutilisees detectees."
              />
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="rounded-xl border border-border bg-card p-6 shadow-card lg:col-span-2"
          >
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-lg font-semibold text-foreground">
                  Renouvellements a surveiller
                </h3>
                <p className="text-sm text-muted-foreground">
                  Fenetre calculee depuis la date manuelle ou le contrat lie
                </p>
              </div>
              <Badge variant="outline" className="w-fit bg-muted/40 text-muted-foreground">
                {summary.renewalsIn60Days} dans 60j
              </Badge>
            </div>
            {upcomingRenewals.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {upcomingRenewals.slice(0, 6).map((tool) => (
                  <div key={tool.id} className="rounded-lg border border-border p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{tool.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {tool.renewalDate} · {tool.ownerEmail ?? tool.teamName ?? "owner manquant"}
                        </p>
                        {tool.contractNoticeDeadline && (
                          <p className="text-xs text-muted-foreground">
                            Preavis: {tool.contractNoticeDeadline}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <Badge variant="outline" className={renewalBadgeClass(tool.renewalWindow)}>
                          {formatRenewalLabel(tool.daysUntilRenewal)}
                        </Badge>
                        <Badge variant="outline" className={renewalSourceClass(tool.renewalDateSource)}>
                          {renewalSourceLabel(tool.renewalDateSource)}
                        </Badge>
                      </div>
                    </div>
                    <div className="mt-3 text-sm text-muted-foreground">
                      {formatCurrency(tool.monthlyCost)}/mois · {formatCurrency(tool.annualCost)}/an
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyPanel
                title="Aucun renouvellement renseigne"
                detail="Ajoutez une date de renouvellement sur les outils billing pour suivre les fenetres 30/60/90 jours."
              />
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="rounded-xl border border-border bg-card p-6 shadow-card lg:col-span-2"
          >
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-lg font-semibold text-foreground">
                  Licence et cout par outil
                </h3>
                <p className="text-sm text-muted-foreground">
                  Donnees manuelles depuis la table Supabase `tools`
                </p>
              </div>
              <Badge variant="outline" className="w-fit bg-muted/40 text-muted-foreground">
                {tools.length} outil{tools.length > 1 ? "s" : ""}
              </Badge>
            </div>
            {tools.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Outil</TableHead>
                    <TableHead>Categorie</TableHead>
                    <TableHead className="text-right">Mensuel</TableHead>
                    <TableHead className="text-right">Licences</TableHead>
                    <TableHead className="text-right">Utilisation</TableHead>
                    <TableHead className="text-right">Cout libre</TableHead>
                    <TableHead>Renouvellement</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead className="text-right">Allocation</TableHead>
                    <TableHead>Contrat</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tools.map((tool) => (
                    <TableRow key={tool.id}>
                      <TableCell className="font-medium">{tool.name}</TableCell>
                      <TableCell>{tool.category}</TableCell>
                      <TableCell className="text-right">{formatCurrency(tool.monthlyCost)}</TableCell>
                      <TableCell className="text-right">{tool.usedSeats}/{tool.totalSeats}</TableCell>
                      <TableCell className="text-right">{formatPercent(tool.utilizationRate)}</TableCell>
                      <TableCell className="text-right">{formatCurrency(tool.unusedSeatCost)}</TableCell>
                      <TableCell>
                        {tool.renewalDate ? (
                          <div className="flex flex-col gap-1">
                            <Badge variant="outline" className={renewalBadgeClass(tool.renewalWindow)}>
                              {formatRenewalLabel(tool.daysUntilRenewal)}
                            </Badge>
                            <Badge variant="outline" className={renewalSourceClass(tool.renewalDateSource)}>
                              {renewalSourceLabel(tool.renewalDateSource)}
                            </Badge>
                          </div>
                        ) : (
                          "Non renseigne"
                        )}
                      </TableCell>
                      <TableCell>{tool.ownerEmail ?? tool.teamName ?? "Non renseigne"}</TableCell>
                      <TableCell className="text-right">{tool.costAllocationPercent}%</TableCell>
                      <TableCell>
                        <div className="max-w-48">
                          <p className="truncate">{tool.linkedContractLabel ?? "Non lie"}</p>
                          {tool.contractNoticeDeadline && (
                            <p className="text-xs text-muted-foreground">Preavis {tool.contractNoticeDeadline}</p>
                          )}
                          {tool.hasRenewalDateConflict && (
                            <p className="text-xs text-destructive">
                              Manuel {tool.manualRenewalDate} / contrat {tool.contractEndDate}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="bg-muted/40 text-muted-foreground">
                          {tool.dataSource}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => openEditDialog(tool)}>
                          <Pencil className="h-4 w-4" />
                          Modifier
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyPanel
                title={isLoading ? "Chargement des donnees finance" : "Aucune donnee finance"}
                detail={isLoading
                  ? "Lecture des outils actifs dans Supabase."
                  : "Connectez Supabase Auth, puis renseignez les couts et licences des outils actifs."}
              />
            )}
          </motion.div>
        </div>
      </div>

      <Dialog open={billingDialogOpen} onOpenChange={setBillingDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingTool ? "Modifier le billing outil" : "Ajouter un outil billing"}</DialogTitle>
            <DialogDescription>
              Donnees manuelles aujourd'hui, pretes a etre remplacees par API, contrat ou facture plus tard.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="billing-name">Outil</Label>
              <Input
                id="billing-name"
                value={form.name}
                onChange={(event) => updateForm("name", event.target.value)}
                placeholder="HubSpot"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="billing-category">Categorie</Label>
              <Input
                id="billing-category"
                value={form.category}
                onChange={(event) => updateForm("category", event.target.value)}
                placeholder="CRM"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="billing-monthly-cost">Cout mensuel</Label>
              <Input
                id="billing-monthly-cost"
                type="number"
                min="0"
                step="1"
                value={form.monthlyCost}
                onChange={(event) => updateForm("monthlyCost", Number(event.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="billing-renewal-date">Renouvellement</Label>
              <Input
                id="billing-renewal-date"
                type="date"
                value={form.renewalDate}
                onChange={(event) => updateForm("renewalDate", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="billing-total-seats">Licences achetees</Label>
              <Input
                id="billing-total-seats"
                type="number"
                min="0"
                step="1"
                value={form.totalSeats}
                onChange={(event) => updateForm("totalSeats", Number(event.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="billing-used-seats">Licences utilisees</Label>
              <Input
                id="billing-used-seats"
                type="number"
                min="0"
                step="1"
                value={form.usedSeats}
                onChange={(event) => updateForm("usedSeats", Number(event.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="billing-owner">Owner</Label>
              <Input
                id="billing-owner"
                type="email"
                value={form.ownerEmail}
                onChange={(event) => updateForm("ownerEmail", event.target.value)}
                placeholder="finance@company.com"
              />
            </div>
            <div className="space-y-2">
              <Label>Equipe</Label>
              <Select
                value={form.teamId || UNCATEGORIZED_TEAM_VALUE}
                onValueChange={(value) => updateForm("teamId", value === UNCATEGORIZED_TEAM_VALUE ? "" : value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Non renseignee" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNCATEGORIZED_TEAM_VALUE}>Non renseignee</SelectItem>
                  {teams.map((team) => (
                    <SelectItem key={team.id} value={team.id}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="billing-allocation">Allocation cout</Label>
              <Input
                id="billing-allocation"
                type="number"
                min="0"
                max="100"
                step="1"
                value={form.costAllocationPercent}
                onChange={(event) => updateForm("costAllocationPercent", Number(event.target.value))}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Contrat lie</Label>
              <Select
                value={form.linkedContractId || UNCATEGORIZED_TEAM_VALUE}
                onValueChange={(value) => updateForm("linkedContractId", value === UNCATEGORIZED_TEAM_VALUE ? "" : value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Aucun contrat" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNCATEGORIZED_TEAM_VALUE}>Aucun contrat</SelectItem>
                  {contracts.map((contract) => (
                    <SelectItem key={contract.id} value={contract.id}>
                      {contract.contractLabel} · {contract.toolName}
                      {contract.endDate ? ` · ${contract.endDate}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setBillingDialogOpen(false)}>
              Annuler
            </Button>
            <Button onClick={() => void handleSaveBillingTool()} disabled={isSaving}>
              {isSaving ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
