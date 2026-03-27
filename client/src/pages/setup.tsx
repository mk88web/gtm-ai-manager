import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Tag, Loader2, ChevronRight, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface GTMAccount {
  accountId: string;
  name: string;
}

interface GTMContainer {
  containerId: string;
  name: string;
  publicId?: string;
}

export default function Setup() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  const [selectedContainerId, setSelectedContainerId] = useState<string>("");

  const { data: accounts, isLoading: loadingAccounts, error: accountsError } = useQuery<GTMAccount[]>({
    queryKey: ["/api/gtm/accounts"],
    queryFn: async () => {
      const res = await fetch("/api/gtm/accounts", { credentials: "include" });
      if (!res.ok) throw new Error("Errore nel caricamento degli account GTM");
      return res.json();
    },
  });

  const { data: containers, isLoading: loadingContainers } = useQuery<GTMContainer[]>({
    queryKey: ["/api/gtm/containers", selectedAccountId],
    queryFn: async () => {
      const res = await fetch(`/api/gtm/containers?accountId=${selectedAccountId}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Errore nel caricamento dei container GTM");
      return res.json();
    },
    enabled: !!selectedAccountId,
  });

  const selectMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/gtm/select", {
        accountId: selectedAccountId,
        containerId: selectedContainerId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/status"] });
    },
    onError: (error: Error) => {
      toast({ title: "Errore", description: error.message, variant: "destructive" });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/auth/logout", {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/status"] });
    },
  });

  const handleAccountChange = (accountId: string) => {
    setSelectedAccountId(accountId);
    setSelectedContainerId("");
  };

  const canContinue = selectedAccountId && selectedContainerId;

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background px-4">
      <div className="w-full max-w-md space-y-6">
        {/* Logo */}
        <div className="flex items-center justify-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
            <Tag className="h-5 w-5 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-bold">GTM AI Manager</h1>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Seleziona Container GTM</CardTitle>
            <CardDescription>
              Scegli l'account e il container su cui vuoi lavorare.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Account selector */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Account GTM</label>
              {loadingAccounts ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Caricamento account...
                </div>
              ) : accountsError ? (
                <p className="text-sm text-destructive">
                  Errore nel caricamento degli account. Prova a riaccedere.
                </p>
              ) : (
                <Select value={selectedAccountId} onValueChange={handleAccountChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleziona un account..." />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts?.map((account) => (
                      <SelectItem key={account.accountId} value={account.accountId}>
                        {account.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Container selector */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Container GTM</label>
              {selectedAccountId && loadingContainers ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Caricamento container...
                </div>
              ) : (
                <Select
                  value={selectedContainerId}
                  onValueChange={setSelectedContainerId}
                  disabled={!selectedAccountId}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        selectedAccountId
                          ? "Seleziona un container..."
                          : "Prima seleziona un account"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {containers?.map((container) => (
                      <SelectItem key={container.containerId} value={container.containerId}>
                        {container.name}
                        {container.publicId && (
                          <span className="ml-2 text-muted-foreground text-xs">
                            ({container.publicId})
                          </span>
                        )}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Confirm button */}
            <Button
              className="w-full mt-2"
              disabled={!canContinue || selectMutation.isPending}
              onClick={() => selectMutation.mutate()}
            >
              {selectMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <ChevronRight className="h-4 w-4 mr-2" />
              )}
              Inizia a lavorare
            </Button>
          </CardContent>
        </Card>

        {/* Logout */}
        <div className="flex justify-center">
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => logoutMutation.mutate()}
            disabled={logoutMutation.isPending}
          >
            <LogOut className="h-3.5 w-3.5 mr-1.5" />
            Esci dall'account Google
          </Button>
        </div>
      </div>
    </div>
  );
}
