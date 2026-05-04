import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToolLogo } from "@/components/tools/ToolLogo";
import { toast } from "sonner";
import { Search, Check } from "lucide-react";
import { CAPABILITY_LABELS, listIntegrationCatalog } from "@/config/integrationCatalog";
import { useIntegrationRequests } from "@/hooks/useIntegrationRequests";

interface AddIntegrationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIntegrationId?: string | null;
  onRequested?: () => void;
}

const requestableIntegrations = listIntegrationCatalog().filter((integration) => integration.priority !== "live");

export function AddIntegrationModal({
  open,
  onOpenChange,
  selectedIntegrationId,
  onRequested,
}: AddIntegrationModalProps) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const { isSubmitting, requestIntegration } = useIntegrationRequests();

  useEffect(() => {
    if (!open) {
      return;
    }

    const selectedRequestableIntegration = requestableIntegrations.some((integration) => integration.id === selectedIntegrationId);
    setSelected(selectedRequestableIntegration ? selectedIntegrationId ?? null : null);
    setSearch("");
  }, [open, selectedIntegrationId]);

  const filteredIntegrations = requestableIntegrations.filter(
    (int) =>
      int.name.toLowerCase().includes(search.toLowerCase()) ||
      int.category.toLowerCase().includes(search.toLowerCase())
  );

  const handleConnect = async () => {
    if (!selected) return;

    const integration = requestableIntegrations.find(i => i.id === selected);
    if (!integration) return;

    const result = await requestIntegration({ integration, notes });

    if (!result.success) {
      toast.error("Demande non enregistrée", {
        description: result.error,
      });
      return;
    }

    toast.success("Demande enregistrée", {
      description: `${integration.name} est ajouté à la feuille de route d'intégration.`
    });
    
    setSelected(null);
    setNotes("");
    setSearch("");
    onRequested?.();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[550px]">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Ajouter une intégration</DialogTitle>
          <DialogDescription>
            Priorisez les prochains connecteurs RevOps et finance.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4 mt-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Rechercher une intégration..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
          
          <div className="grid grid-cols-1 gap-2 max-h-[340px] overflow-y-auto sm:grid-cols-2">
            {filteredIntegrations.map((int) => (
              <button
                key={int.id}
                type="button"
                onClick={() => setSelected(int.id)}
                className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-all ${
                  selected === int.id 
                    ? "border-primary bg-accent" 
                    : "border-border hover:border-primary/50"
                }`}
              >
                <ToolLogo name={int.name} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">{int.name}</p>
                  <p className="text-xs text-muted-foreground">{int.category}</p>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">
                    {int.capabilities
                      .filter((capability) => capability.status !== "planned")
                      .slice(0, 3)
                      .map((capability) => CAPABILITY_LABELS[capability.id])
                      .join(" · ") || "Roadmap"}
                  </p>
                </div>
                {selected === int.id && (
                  <Check className="h-4 w-4 text-primary shrink-0" />
                )}
              </button>
            ))}
          </div>
          
          {filteredIntegrations.length === 0 && (
            <p className="text-center text-muted-foreground py-8">
              Aucune intégration trouvée
            </p>
          )}

          <div className="space-y-2">
            <Label htmlFor="integration-request-notes">Contexte</Label>
            <Textarea
              id="integration-request-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Ex: nous utilisons Zendesk pour 18 agents support, priorite offboarding."
              rows={3}
            />
          </div>
        </div>
        
        <DialogFooter className="mt-6">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button onClick={handleConnect} disabled={!selected || isSubmitting}>
            {isSubmitting ? "Enregistrement..." : "Demander"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
