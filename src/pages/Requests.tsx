import { motion } from "framer-motion";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { AccessRequest } from "@/components/requests/RequestItem";
import { RequestItem } from "@/components/requests/RequestItem";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Clock, CheckCircle, XCircle, Filter, RefreshCw, UserCheck, UserMinus } from "lucide-react";
import { useAccessRequests } from "@/hooks/useAccessRequests";
import { toast } from "sonner";

type StatusFilter = "all" | "pending" | "approved" | "rejected";
type OwnerFilter = "all" | "mine" | "unassigned";

export default function Requests() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>("all");
  const [decisionRequest, setDecisionRequest] = useState<AccessRequest | null>(null);
  const [decisionStatus, setDecisionStatus] = useState<"approved" | "rejected" | null>(null);
  const [decisionNote, setDecisionNote] = useState("");
  const {
    requests,
    isLoading,
    isUpdating,
    error,
    currentUserId,
    refetch,
    assignRequestToMe,
    approveRequest,
    rejectRequest,
  } = useAccessRequests();

  const filteredRequests = requests.filter((request) => {
    const statusMatches = filter === "all" ? true : request.status === filter;
    const ownerMatches = ownerFilter === "all"
      ? true
      : ownerFilter === "mine"
        ? Boolean(currentUserId) && request.reviewerId === currentUserId
        : !request.reviewerId;

    return statusMatches && ownerMatches;
  });

  const pendingCount = requests.filter(r => r.status === "pending").length;
  const approvedCount = requests.filter(r => r.status === "approved").length;
  const rejectedCount = requests.filter(r => r.status === "rejected").length;
  const mineCount = currentUserId
    ? requests.filter((request) => request.reviewerId === currentUserId).length
    : 0;
  const unassignedCount = requests.filter((request) => !request.reviewerId).length;

  const openDecisionDialog = (request: AccessRequest, status: "approved" | "rejected") => {
    setDecisionRequest(request);
    setDecisionStatus(status);
    setDecisionNote("");
  };

  const closeDecisionDialog = () => {
    setDecisionRequest(null);
    setDecisionStatus(null);
    setDecisionNote("");
  };

  const handleDecisionSubmit = async () => {
    if (!decisionRequest || !decisionStatus) {
      return;
    }

    const result = decisionStatus === "approved"
      ? await approveRequest(decisionRequest.id, decisionNote)
      : await rejectRequest(decisionRequest.id, decisionNote);

    if (result.success) {
      toast.success(decisionStatus === "approved" ? "Demande approuvee" : "Demande refusee");
      closeDecisionDialog();
    } else {
      toast.error(result.error);
    }
  };

  const handleAssignToMe = async (requestId: string) => {
    const result = await assignRequestToMe(requestId);
    if (result.success) {
      toast.success("Demande assignee");
    } else {
      toast.error(result.error);
    }
  };

  return (
    <DashboardLayout>
      <div className="p-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"
        >
          <div>
            <h1 className="font-display text-display-md text-foreground">Demandes d'accès</h1>
            <p className="mt-1 text-body-md text-muted-foreground">
              Gérez les demandes d'accès aux outils de votre équipe
            </p>
          </div>
          <Button variant="outline" onClick={() => void refetch()} disabled={isLoading}>
            <RefreshCw className={isLoading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            Actualiser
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

        {/* Stats pills */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mb-6 flex flex-wrap gap-3"
        >
          <button
            onClick={() => setFilter("all")}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              filter === "all" 
                ? "bg-primary text-primary-foreground" 
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
          >
            Toutes
            <span className="rounded-full bg-background/20 px-2 py-0.5 text-xs">
              {requests.length}
            </span>
          </button>
          <button
            onClick={() => setFilter("pending")}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              filter === "pending" 
                ? "bg-warning text-warning-foreground" 
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
          >
            <Clock className="h-4 w-4" />
            En attente
            <span className="rounded-full bg-background/20 px-2 py-0.5 text-xs">
              {pendingCount}
            </span>
          </button>
          <button
            onClick={() => setFilter("approved")}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              filter === "approved" 
                ? "bg-success text-success-foreground" 
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
          >
            <CheckCircle className="h-4 w-4" />
            Approuvées
            <span className="rounded-full bg-background/20 px-2 py-0.5 text-xs">
              {approvedCount}
            </span>
          </button>
          <button
            onClick={() => setFilter("rejected")}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              filter === "rejected" 
                ? "bg-destructive text-destructive-foreground" 
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
          >
            <XCircle className="h-4 w-4" />
            Refusées
            <span className="rounded-full bg-background/20 px-2 py-0.5 text-xs">
              {rejectedCount}
            </span>
          </button>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="mb-6 flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="text-sm font-medium text-foreground">Responsable</p>
            <p className="text-xs text-muted-foreground">
              Filtre operationnel uniquement; les droits restent controles par Supabase.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={ownerFilter === "all" ? "default" : "outline"}
              size="sm"
              onClick={() => setOwnerFilter("all")}
            >
              <Filter className="h-4 w-4" />
              Tous
              <span className="ml-1 rounded-full bg-background/20 px-2 py-0.5 text-xs">{requests.length}</span>
            </Button>
            <Button
              type="button"
              variant={ownerFilter === "mine" ? "default" : "outline"}
              size="sm"
              onClick={() => setOwnerFilter("mine")}
            >
              <UserCheck className="h-4 w-4" />
              A moi
              <span className="ml-1 rounded-full bg-background/20 px-2 py-0.5 text-xs">{mineCount}</span>
            </Button>
            <Button
              type="button"
              variant={ownerFilter === "unassigned" ? "default" : "outline"}
              size="sm"
              onClick={() => setOwnerFilter("unassigned")}
            >
              <UserMinus className="h-4 w-4" />
              Non assignees
              <span className="ml-1 rounded-full bg-background/20 px-2 py-0.5 text-xs">{unassignedCount}</span>
            </Button>
          </div>
        </motion.div>

        {/* Request list */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="space-y-3"
        >
          {filteredRequests.map((request, index) => (
            <motion.div
              key={request.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.05 * index }}
            >
              <RequestItem
                request={request}
                onApprove={isUpdating ? undefined : () => openDecisionDialog(request, "approved")}
                onReject={isUpdating ? undefined : () => openDecisionDialog(request, "rejected")}
                onAssignToMe={isUpdating ? undefined : handleAssignToMe}
                onOpenLifecycle={(lifecycleRequestId) => navigate(`/dashboard/lifecycle/${lifecycleRequestId}`)}
                currentUserId={currentUserId}
              />
            </motion.div>
          ))}
        </motion.div>

        {filteredRequests.length === 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center justify-center py-16 text-center"
          >
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
              <Filter className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="font-display text-lg font-semibold text-foreground">
              {isLoading ? "Chargement des demandes" : "Aucune demande"}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {isLoading
                ? "Lecture des demandes dans Supabase."
                : "Il n'y a pas de demandes correspondant à ce filtre"}
            </p>
          </motion.div>
        )}

        <Dialog open={Boolean(decisionRequest)} onOpenChange={(open) => !open && closeDecisionDialog()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {decisionStatus === "approved" ? "Approuver la demande" : "Refuser la demande"}
              </DialogTitle>
              <DialogDescription>
                Ajoutez une note optionnelle pour garder le contexte de decision dans l'historique.
              </DialogDescription>
            </DialogHeader>

            {decisionRequest && (
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
                <p className="font-medium text-foreground">{decisionRequest.userName}</p>
                <p className="text-muted-foreground">{decisionRequest.toolName} · {decisionRequest.team}</p>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="decision-note">Note de decision</Label>
              <Textarea
                id="decision-note"
                value={decisionNote}
                onChange={(event) => setDecisionNote(event.target.value)}
                placeholder="Ex: approuve pour le plan Q2, refuse car outil deja remplace..."
                className="min-h-28"
              />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={closeDecisionDialog}>
                Annuler
              </Button>
              <Button
                variant={decisionStatus === "rejected" ? "destructive" : "default"}
                disabled={isUpdating}
                onClick={() => void handleDecisionSubmit()}
              >
                {decisionStatus === "approved" ? "Approuver" : "Refuser"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
