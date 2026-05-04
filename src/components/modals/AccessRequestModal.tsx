import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ToolLogo } from "@/components/tools/ToolLogo";
import { toast } from "sonner";
import { Tool } from "@/components/tools/ToolCard";
import { supabase } from "@/integrations/supabase/client";
import { isDevAuthBypassEnabled } from "@/lib/devAuth";
import { useAuth } from "@/hooks/useAuth";

interface AccessRequestModalProps {
  tool: Tool | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestCreated?: (toolId: string) => void;
}

export function AccessRequestModal({ tool, open, onOpenChange, onRequestCreated }: AccessRequestModalProps) {
  const { user } = useAuth();
  const [reason, setReason] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  if (!tool) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      toast.error("Connexion requise");
      return;
    }

    if (isDevAuthBypassEnabled) {
      toast.error("Connect Supabase Auth before creating access requests.");
      return;
    }

    setIsLoading(true);

    try {
      const { error } = await supabase
        .from("access_requests")
        .insert({
          user_id: user.id,
          tool_id: tool.id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
            ? tool.id
            : null,
          tool_name: tool.name,
          tool_category: tool.category,
          notes: reason,
          status: "pending",
        });

      if (error) {
        throw error;
      }

      toast.success("Demande envoyée", {
        description: `Votre demande d'accès à ${tool.name} a été soumise.`,
      });

      onRequestCreated?.(tool.id);
      setReason("");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible d'envoyer la demande");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[450px]">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <ToolLogo name={tool.name} size="md" />
            <div>
              <DialogTitle className="font-display">Demander l'accès</DialogTitle>
              <p className="text-sm text-muted-foreground">{tool.name}</p>
            </div>
          </div>
          <DialogDescription>
            Expliquez pourquoi vous avez besoin d'accéder à cet outil.
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          <div className="space-y-2">
            <Label htmlFor="reason">Justification</Label>
            <Textarea
              id="reason"
              placeholder="Décrivez votre besoin et comment cet outil vous aidera dans votre travail..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              required
            />
          </div>
          
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? "Envoi..." : "Envoyer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
