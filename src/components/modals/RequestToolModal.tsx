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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isDevAuthBypassEnabled } from "@/lib/devAuth";
import { useAuth } from "@/hooks/useAuth";

interface RequestToolModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const categories = ["CRM", "Communication", "Productivité", "Développement", "Design", "RH", "Finance", "Marketing"];

export function RequestToolModal({ open, onOpenChange }: RequestToolModalProps) {
  const { user } = useAuth();
  const [toolName, setToolName] = useState("");
  const [category, setCategory] = useState("");
  const [reason, setReason] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      toast.error("Connexion requise");
      return;
    }

    if (isDevAuthBypassEnabled) {
      toast.error("Connect Supabase Auth before creating tool requests.");
      return;
    }

    setIsLoading(true);

    try {
      const { error } = await supabase
        .from("access_requests")
        .insert({
          user_id: user.id,
          tool_id: null,
          tool_name: toolName.trim(),
          tool_category: category,
          notes: reason,
          status: "pending",
        });

      if (error) {
        throw error;
      }

      toast.success("Demande envoyée", {
        description: `Votre demande pour ${toolName} a été soumise avec succès.`,
      });

      setToolName("");
      setCategory("");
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
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Demander un nouvel outil</DialogTitle>
          <DialogDescription>
            Soumettez une demande pour ajouter un nouvel outil à votre bibliothèque.
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label htmlFor="toolName">Nom de l'outil</Label>
            <Input
              id="toolName"
              placeholder="Ex: Notion, Slack, Figma..."
              value={toolName}
              onChange={(e) => setToolName(e.target.value)}
              required
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="category">Catégorie</Label>
            <Select value={category} onValueChange={setCategory} required>
              <SelectTrigger>
                <SelectValue placeholder="Sélectionnez une catégorie" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="reason">Justification</Label>
            <Textarea
              id="reason"
              placeholder="Expliquez pourquoi vous avez besoin de cet outil..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              required
            />
          </div>
          
          <DialogFooter className="mt-6">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? "Envoi en cours..." : "Envoyer la demande"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
