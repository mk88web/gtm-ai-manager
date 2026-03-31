import { useState, useEffect } from "react";
import { QueryClientProvider, useQuery, useMutation } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { queryClient } from "@/lib/queryClient";
import Home from "@/pages/home";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Loader2, Tag, LogIn, ChevronRight } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface AuthStatus {
  authenticated: boolean;
  selectedAccountId?: string;
  selectedContainerId?: string;
  selectedContainerName?: string;
}

interface GTMAccount {
  accountId: string;
  name: string;
}

interface GTMContainer {
  containerId: string;
  name: string;
  publicId: string;
}

// ── Login page ────────────────────────────────────────────────
function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="text-center pb-2">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mx-auto mb-4">
            <Tag className="h-7 w-7 text-primary-foreground" />
          </div>
          <CardTitle className="text-2xl">GTM AI Manager</CardTitle>
          <CardDescription>
            Gestisci Google Tag Manager con linguaggio naturale e AI
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4">
          <a href="/auth/google" className="block">
            <Button className="w-full gap-3" size="lg">
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Accedi con Google
            </Button>
          </a>
          <p className="text-xs text-muted-foreground text-center mt-4">
            Saranno richieste le autorizzazioni per leggere e modificare i tuoi container GTM
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Setup page: seleziona account e container ─────────────────
function SetupPage({ onDone }: { onDone: () => void }) {
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  const [selectedContainerId, setSelectedContainerId] = useState<string>("");
  const [selectedContainerName, setSelectedContainerName] = useState<string>("");

  const { data: accounts, isLoading: loadingAccounts } = useQuery<GTMAccount[]>({
    queryKey: ["/api/gtm/accounts"],
    queryFn: async () => {
      const res = await fetch("/api/gtm/accounts");
      if (!res.ok) throw new Error("Errore caricamento account");
      return res.json();
    },
  });

  const { data: containers, isLoading: loadingContainers } = useQuery<GTMContainer[]>({
    queryKey: ["/api/gtm/containers", selectedAccountId],
    queryFn: async () => {
      const res = await fetch(`/api/gtm/containers?accountId=${selectedAccountId}`);
      if (!res.ok) throw new Error("Errore caricamento container");
      return res.json();
    },
    enabled: !!selectedAccountId,
  });

  const selectMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/gtm/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selectedAccountId,
          containerId: selectedContainerId,
          containerName: selectedContainerName,
        }),
      });
      if (!res.ok) throw new Error("Errore selezione container");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/status"] });
      onDone();
    },
  });

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="text-center pb-2">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mx-auto mb-4">
            <Tag className="h-7 w-7 text-primary-foreground" />
          </div>
          <CardTitle className="text-xl">Seleziona il Container GTM</CardTitle>
          <CardDescription>
            Scegli su quale account e container vuoi lavorare
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          {/* Account selector */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Account GTM</label>
            {loadingAccounts ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Caricamento account…
              </div>
            ) : (
              <Select value={selectedAccountId} onValueChange={(val) => {
                setSelectedAccountId(val);
                setSelectedContainerId("");
                setSelectedContainerName("");
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="Seleziona account…" />
                </SelectTrigger>
                <SelectContent>
                  {accounts?.map((a) => (
                    <SelectItem key={a.accountId} value={a.accountId}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* Container selector */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Container</label>
            {selectedAccountId && loadingContainers ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Caricamento container…
              </div>
            ) : (
              <Select
                value={selectedContainerId}
                onValueChange={(val) => {
                  setSelectedContainerId(val);
                  const c = containers?.find((c) => c.containerId === val);
                  setSelectedContainerName(c?.name || val);
                }}
                disabled={!selectedAccountId}
              >
                <SelectTrigger>
                  <SelectValue placeholder={selectedAccountId ? "Seleziona container…" : "Prima seleziona un account"} />
                </SelectTrigger>
                <SelectContent>
                  {containers?.map((c) => (
                    <SelectItem key={c.containerId} value={c.containerId}>
                      {c.name} <span className="text-muted-foreground ml-1">({c.publicId})</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <Button
            className="w-full gap-2 mt-2"
            disabled={!selectedAccountId || !selectedContainerId || selectMutation.isPending}
            onClick={() => selectMutation.mutate()}
          >
            {selectMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
            Inizia a lavorare
          </Button>

          <div className="text-center pt-1">
            <a href="/auth/logout" className="text-xs text-muted-foreground hover:underline"
              onClick={async (e) => {
                e.preventDefault();
                await fetch("/auth/logout", { method: "POST" });
                window.location.href = "/";
              }}>
              Cambia account Google
            </a>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Main router ───────────────────────────────────────────────
function AppRouter() {
  const [setupDone, setSetupDone] = useState(false);

  const { data: authStatus, isLoading } = useQuery<AuthStatus>({
    queryKey: ["/api/auth/status"],
    queryFn: async () => {
      const res = await fetch("/api/auth/status");
      return res.json();
    },
    refetchInterval: 0,
    staleTime: 0,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!authStatus?.authenticated) {
    return <LoginPage />;
  }

  if (!authStatus.selectedContainerId && !setupDone) {
    return <SetupPage onDone={() => setSetupDone(true)} />;
  }

  return <Home authStatus={authStatus} />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AppRouter />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
