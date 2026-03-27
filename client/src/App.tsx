import { Switch, Route } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { queryClient } from "@/lib/queryClient";
import Home from "@/pages/home";
import Setup from "@/pages/setup";
import NotFound from "@/pages/not-found";
import { Tag, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AuthStatus } from "@shared/schema.ts";
import { apiRequest } from "@/lib/queryClient";

function LoginPage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background gap-8 px-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
          <Tag className="h-5 w-5 text-primary-foreground" />
        </div>
        <h1 className="text-2xl font-bold">GTM AI Manager</h1>
      </div>

      <div className="text-center max-w-sm space-y-2">
        <p className="text-muted-foreground">
          Gestisci Google Tag Manager con linguaggio naturale. Accedi con il tuo
          account Google per iniziare.
        </p>
      </div>

      <Button size="lg" asChild>
        <a href="/auth/google" className="flex items-center gap-2">
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              fill="#4285F4"
            />
            <path
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              fill="#34A853"
            />
            <path
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              fill="#FBBC05"
            />
            <path
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              fill="#EA4335"
            />
          </svg>
          Accedi con Google
        </a>
      </Button>
    </div>
  );
}

function Router() {
  const queryClient = useQueryClient();

  const { data: authStatus, isLoading } = useQuery<AuthStatus>({
    queryKey: ["/api/auth/status"],
    queryFn: async () => {
      const res = await fetch("/api/auth/status", { credentials: "include" });
      return res.json();
    },
    refetchInterval: false,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!authStatus?.authenticated) {
    return <LoginPage />;
  }

  if (!authStatus?.selectedContainerId) {
    return <Setup />;
  }

  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Router />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
