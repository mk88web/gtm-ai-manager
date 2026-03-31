import { useState, useRef, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mic, MicOff, Send, Tag, Zap, Variable, Eye, CheckCircle, XCircle, Loader2, RefreshCw, Plus, ExternalLink, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  gtmPayload?: GTMPayload;
  status?: "pending" | "confirmed" | "published" | "error";
}

interface GTMPayload {
  type: "tag" | "trigger" | "variable" | "workspace";
  name: string;
  description?: string;
  config: Record<string, unknown>;
}

interface GTMItem {
  id: string;
  type: string;
  name: string;
  createdAt: string;
  status: "published" | "draft";
  workspaceId?: string;
  gtmWorkspaceUrl?: string;
}

interface GTMStatus {
  connected: boolean;
  accountId?: string;
  containerId?: string;
  containerName?: string;
}

// Declare SpeechRecognition types
declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognition;
    webkitSpeechRecognition: new () => SpeechRecognition;
  }
}

interface AuthStatus {
  authenticated: boolean;
  selectedAccountId?: string;
  selectedContainerId?: string;
  selectedContainerName?: string;
}

export default function Home({ authStatus }: { authStatus?: AuthStatus }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      content: "Ciao! Sono il tuo GTM AI Manager. Dimmi cosa vuoi configurare su Google Tag Manager. Ad esempio:\n\n• 'Crea un tag GA4 per tracciare i click sul bottone di acquisto'\n• 'Aggiungi un trigger per la visualizzazione della pagina /checkout'\n• 'Crea una variabile dataLayer per user_id'",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<GTMPayload | null>(null);
  const [pendingPayloads, setPendingPayloads] = useState<GTMPayload[] | null>(null);
  const [pendingMessageId, setPendingMessageId] = useState<string | null>(null);
  const [lastPublished, setLastPublished] = useState<{ workspaceId: string; gtmWorkspaceUrl: string; name: string } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  // Fetch GTM status
  const { data: gtmStatus } = useQuery<GTMStatus>({
    queryKey: ["/api/gtm/status"],
    queryFn: async () => {
      const res = await fetch("/api/gtm/status");
      return res.json();
    },
    refetchInterval: 30000,
  });

  // Fetch recent GTM items
  const { data: recentItems } = useQuery<GTMItem[]>({
    queryKey: ["/api/gtm/items"],
    queryFn: async () => {
      const res = await fetch("/api/gtm/items");
      return res.json();
    },
  });

  // AI chat mutation
  const chatMutation = useMutation({
    mutationFn: async (userMessage: string) => {
      const res = await apiRequest("POST", "/api/chat", {
        message: userMessage,
        history: messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
      });
      return res.json();
    },
    onSuccess: (data: { message: string; gtmPayload?: GTMPayload; gtmPayloads?: GTMPayload[] }) => {
      const hasPayload = !!data.gtmPayload || (data.gtmPayloads && data.gtmPayloads.length > 0);
      const assistantMessage: Message = {
        id: Date.now().toString(),
        role: "assistant",
        content: data.message,
        timestamp: new Date(),
        gtmPayload: data.gtmPayload || data.gtmPayloads?.[0],
        status: hasPayload ? "pending" : undefined,
      };
      setMessages((prev) => [...prev, assistantMessage]);
      if (data.gtmPayloads && data.gtmPayloads.length > 0) {
        setPendingPayloads(data.gtmPayloads);
        setPendingPayload(null);
        setPendingMessageId(assistantMessage.id);
      } else if (data.gtmPayload) {
        setPendingPayload(data.gtmPayload);
        setPendingPayloads(null);
        setPendingMessageId(assistantMessage.id);
      }
    },
    onError: (error: Error) => {
      toast({ title: "Errore", description: error.message, variant: "destructive" });
    },
  });

  // Publish batch of payloads (trigger + tag in sequence)
  const publishBatchMutation = useMutation({
    mutationFn: async (payloads: GTMPayload[]) => {
      const res = await apiRequest("POST", "/api/gtm/publish-batch", { payloads });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Errore sconosciuto");
      return data;
    },
    onSuccess: (data: { workspaceId?: string; gtmWorkspaceUrl?: string }) => {
      if (pendingMessageId) {
        setMessages((prev) =>
          prev.map((m) => m.id === pendingMessageId ? { ...m, status: "published" } : m)
        );
      }
      if (data.workspaceId && data.gtmWorkspaceUrl && pendingPayloads) {
        setLastPublished({ workspaceId: data.workspaceId, gtmWorkspaceUrl: data.gtmWorkspaceUrl, name: pendingPayloads.map(p => p.name).join(" + ") });
      }
      setPendingPayloads(null);
      setPendingPayload(null);
      setPendingMessageId(null);
      queryClient.invalidateQueries({ queryKey: ["/api/gtm/items"] });
      toast({
        title: "Salvati nel workspace GTM ✓",
        description: data.gtmWorkspaceUrl ? `Workspace #${data.workspaceId} — clicca "Pubblica Versione" per mandarlo live.` : "Configurazione salvata.",
      });
    },
    onError: (error: Error) => {
      if (pendingMessageId) {
        setMessages((prev) =>
          prev.map((m) => m.id === pendingMessageId ? { ...m, status: "error" } : m)
        );
      }
      toast({ title: "Errore pubblicazione", description: error.message, variant: "destructive" });
    },
  });

  // Publish to GTM mutation (saves to workspace draft)
  const publishMutation = useMutation({
    mutationFn: async (payload: GTMPayload) => {
      const res = await apiRequest("POST", "/api/gtm/publish", payload);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Errore sconosciuto");
      return data;
    },
    onSuccess: (data: { workspaceId?: string; gtmWorkspaceUrl?: string; item?: GTMItem }) => {
      if (pendingMessageId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingMessageId ? { ...m, status: "published" } : m
          )
        );
      }
      if (data.workspaceId && data.gtmWorkspaceUrl && pendingPayload) {
        setLastPublished({ workspaceId: data.workspaceId, gtmWorkspaceUrl: data.gtmWorkspaceUrl, name: pendingPayload.name });
      }
      setPendingPayload(null);
      setPendingMessageId(null);
      queryClient.invalidateQueries({ queryKey: ["/api/gtm/items"] });
      toast({
        title: "Salvato nel workspace GTM ✓",
        description: data.gtmWorkspaceUrl
          ? `Workspace #${data.workspaceId} — clicca "Pubblica Versione" per mandarlo live.`
          : "Configurazione salvata.",
      });
    },
    onError: (error: Error) => {
      if (pendingMessageId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingMessageId ? { ...m, status: "error" } : m
          )
        );
      }
      toast({ title: "Errore pubblicazione", description: error.message, variant: "destructive" });
    },
  });

  // Publish GTM version mutation (makes changes live)
  const publishVersionMutation = useMutation({
    mutationFn: async (workspaceId: string) => {
      const res = await apiRequest("POST", "/api/gtm/publish-version", { workspaceId });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Errore sconosciuto");
      return data;
    },
    onSuccess: (data: { gtmVersionUrl?: string }) => {
      setLastPublished(null);
      queryClient.invalidateQueries({ queryKey: ["/api/gtm/items"] });
      toast({ title: "Versione pubblicata! 🚀", description: "Le modifiche sono ora live su GTM." });
      if (data.gtmVersionUrl) window.open(data.gtmVersionUrl, "_blank");
    },
    onError: (error: Error) => {
      toast({ title: "Errore pubblicazione versione", description: error.message, variant: "destructive" });
    },
  });

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = () => {
    if (!input.trim() || chatMutation.isPending) return;
    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMessage]);
    chatMutation.mutate(input);
    setInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const toggleVoice = () => {
    const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) {
      toast({ title: "Non supportato", description: "Il riconoscimento vocale non è supportato in questo browser.", variant: "destructive" });
      return;
    }
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const recognition = new SpeechRecognitionAPI();
    recognition.lang = "it-IT";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInput((prev) => prev + (prev ? " " : "") + transcript);
      setIsListening(false);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
  };

  const handleConfirm = () => {
    if (pendingPayloads && pendingPayloads.length > 0) {
      publishBatchMutation.mutate(pendingPayloads);
    } else if (pendingPayload) {
      publishMutation.mutate(pendingPayload);
    }
  };

  const isPublishing = publishMutation.isPending || publishBatchMutation.isPending;

  const handleReject = () => {
    if (pendingMessageId) {
      setMessages((prev) =>
        prev.map((m) => (m.id === pendingMessageId ? { ...m, status: "error" } : m))
      );
    }
    setPendingPayload(null);
    setPendingPayloads(null);
    setPendingMessageId(null);
    setMessages((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        role: "assistant",
        content: "Ok, ho annullato la configurazione. Dimmi come vuoi modificarla o cosa vuoi fare.",
        timestamp: new Date(),
      },
    ]);
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "tag": return <Tag className="h-3 w-3" />;
      case "trigger": return <Zap className="h-3 w-3" />;
      case "variable": return <Variable className="h-3 w-3" />;
      default: return <Tag className="h-3 w-3" />;
    }
  };

  const getTypeColor = (type: string): "default" | "secondary" | "outline" | "destructive" | "success" | "warning" => {
    switch (type) {
      case "tag": return "default";
      case "trigger": return "warning";
      case "variable": return "secondary";
      default: return "outline";
    }
  };

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* Header */}
      <header className="border-b px-6 py-4 flex items-center justify-between bg-card">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Tag className="h-4 w-4 text-primary-foreground" />
          </div>
          <div>
            <h1 className="font-semibold text-lg">GTM AI Manager</h1>
            <p className="text-xs text-muted-foreground">Gestisci Google Tag Manager con linguaggio naturale</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {gtmStatus?.connected ? (
            <Badge variant="success" className="gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-green-600 inline-block" />
              {authStatus?.selectedContainerName || "GTM Connesso"}
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1 text-muted-foreground">
              <span className="w-1.5 h-1.5 rounded-full bg-gray-400 inline-block" />
              GTM Non configurato
            </Badge>
          )}
          <button
            onClick={async () => {
              await fetch("/auth/logout", { method: "POST" });
              window.location.href = "/";
            }}
            className="text-xs text-muted-foreground hover:underline ml-1"
          >
            Logout
          </button>
        </div>
      </header>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left panel: Chat */}
        <div className="flex flex-col w-1/2 border-r">
          {/* Messages */}
          <ScrollArea className="flex-1 p-4" ref={scrollRef}>
            <div className="space-y-4">
              {messages.map((message) => (
                <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                    message.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted"
                  }`}>
                    <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                    {message.gtmPayload && (
                      <div className="mt-2 flex items-center gap-1.5">
                        <Badge variant={getTypeColor(message.gtmPayload.type)} className="gap-1 text-xs">
                          {getTypeIcon(message.gtmPayload.type)}
                          {message.gtmPayload.type.toUpperCase()}
                        </Badge>
                        <span className="text-xs font-medium">{message.gtmPayload.name}</span>
                        {message.status === "published" && <CheckCircle className="h-3.5 w-3.5 text-green-500 ml-1" />}
                        {message.status === "error" && <XCircle className="h-3.5 w-3.5 text-red-500 ml-1" />}
                      </div>
                    )}
                    <p className="text-xs opacity-50 mt-1">
                      {message.timestamp.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              ))}
              {chatMutation.isPending && (
                <div className="flex justify-start">
                  <div className="bg-muted rounded-2xl px-4 py-3">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Confirm/Reject bar */}
          {(pendingPayload || (pendingPayloads && pendingPayloads.length > 0)) && !lastPublished && (
            <div className="border-t p-3 bg-yellow-50 flex items-center justify-between gap-2">
              <p className="text-sm text-yellow-800 flex-1">
                {pendingPayloads && pendingPayloads.length > 1 ? (
                  <>Vuoi salvare <strong>{pendingPayloads.length} elementi</strong> ({pendingPayloads.map(p => `${p.type}: ${p.name}`).join(", ")}) nel workspace GTM?</>
                ) : (
                  <>Vuoi salvare <strong>{(pendingPayload || pendingPayloads?.[0])?.name}</strong> ({(pendingPayload || pendingPayloads?.[0])?.type}) nel workspace GTM?</>
                )}
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={handleReject} disabled={isPublishing}>
                  <XCircle className="h-4 w-4" /> Annulla
                </Button>
                <Button size="sm" onClick={handleConfirm} disabled={isPublishing}>
                  {isPublishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                  Salva in GTM
                </Button>
              </div>
            </div>
          )}

          {/* Post-publish banner: show workspace link + publish version button */}
          {lastPublished && (
            <div className="border-t p-3 bg-green-50 flex items-center justify-between gap-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm text-green-800 font-medium">
                  ✓ <strong>{lastPublished.name}</strong> salvato nel workspace #{lastPublished.workspaceId}
                </p>
                <p className="text-xs text-green-700 mt-0.5">
                  È una bozza — non ancora live. Pubblica la versione per attivarlo.
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <Button size="sm" variant="outline" asChild>
                  <a href={lastPublished.gtmWorkspaceUrl} target="_blank" rel="noopener noreferrer" className="gap-1">
                    <ExternalLink className="h-3.5 w-3.5" /> Vedi in GTM
                  </a>
                </Button>
                <Button
                  size="sm"
                  onClick={() => publishVersionMutation.mutate(lastPublished.workspaceId)}
                  disabled={publishVersionMutation.isPending}
                  className="gap-1 bg-green-600 hover:bg-green-700"
                >
                  {publishVersionMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Rocket className="h-3.5 w-3.5" />}
                  Pubblica Versione
                </Button>
              </div>
            </div>
          )}

          {/* Input area */}
          <div className="border-t p-4">
            <div className="flex gap-2 items-end">
              <div className="flex-1 relative">
                <Textarea
                  placeholder="Scrivi un comando in linguaggio naturale... (es. 'Crea un tag GA4 per tracciare i click sul pulsante acquista')"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  rows={2}
                  className="resize-none pr-2"
                />
              </div>
              <Button
                size="icon"
                variant={isListening ? "destructive" : "outline"}
                onClick={toggleVoice}
                className="shrink-0"
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </Button>
              <Button
                size="icon"
                onClick={handleSend}
                disabled={!input.trim() || chatMutation.isPending}
                className="shrink-0"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Premi Invio per inviare • Shift+Invio per andare a capo • Clicca il microfono per input vocale
            </p>
          </div>
        </div>

        {/* Right panel: Preview & History */}
        <div className="flex flex-col w-1/2">
          <Tabs defaultValue="preview" className="flex flex-col h-full">
            <div className="border-b px-4 pt-3">
              <TabsList>
                <TabsTrigger value="preview">
                  <Eye className="h-3.5 w-3.5 mr-1.5" /> Preview JSON
                </TabsTrigger>
                <TabsTrigger value="history">
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Ultimi Elementi
                </TabsTrigger>
              </TabsList>
            </div>

            {/* JSON Preview */}
            <TabsContent value="preview" className="flex-1 m-0 overflow-hidden">
              <ScrollArea className="h-full p-4">
                {pendingPayloads && pendingPayloads.length > 0 ? (
                  <div className="space-y-4">
                    {pendingPayloads.map((p, i) => (
                      <div key={i}>
                        <div className="flex items-center gap-2 mb-2">
                          <Badge variant={getTypeColor(p.type)} className="gap-1">
                            {getTypeIcon(p.type)}
                            {p.type.toUpperCase()}
                          </Badge>
                          <span className="font-medium text-sm">{p.name}</span>
                        </div>
                        <pre className="bg-muted rounded-lg p-4 text-xs overflow-auto font-mono leading-relaxed">
                          {JSON.stringify(p.config, null, 2)}
                        </pre>
                      </div>
                    ))}
                  </div>
                ) : pendingPayload ? (
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <Badge variant={getTypeColor(pendingPayload.type)} className="gap-1">
                        {getTypeIcon(pendingPayload.type)}
                        {pendingPayload.type.toUpperCase()}
                      </Badge>
                      <span className="font-medium text-sm">{pendingPayload.name}</span>
                    </div>
                    {pendingPayload.description && (
                      <p className="text-sm text-muted-foreground mb-3">{pendingPayload.description}</p>
                    )}
                    <pre className="bg-muted rounded-lg p-4 text-xs overflow-auto font-mono leading-relaxed">
                      {JSON.stringify(pendingPayload.config, null, 2)}
                    </pre>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full text-center py-16">
                    <Eye className="h-12 w-12 text-muted-foreground/40 mb-4" />
                    <p className="text-muted-foreground text-sm">
                      La preview JSON della configurazione GTM apparirà qui quando l'AI genererà un payload.
                    </p>
                  </div>
                )}
              </ScrollArea>
            </TabsContent>

            {/* Recent items */}
            <TabsContent value="history" className="flex-1 m-0 overflow-hidden">
              <ScrollArea className="h-full p-4">
                {recentItems && recentItems.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground mb-3">Ultimi elementi creati/modificati</p>
                    {recentItems.map((item) => (
                      <Card key={item.id} className="p-3">
                        <div className="flex items-center gap-2">
                          <Badge variant={getTypeColor(item.type)} className="gap-1 shrink-0">
                            {getTypeIcon(item.type)}
                            {item.type.toUpperCase()}
                          </Badge>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{item.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {new Date(item.createdAt).toLocaleString("it-IT")}
                              {item.workspaceId && ` · workspace #${item.workspaceId}`}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Badge variant={item.status === "published" ? "success" : "outline"} className="text-xs">
                              {item.status === "draft" ? "bozza" : item.status}
                            </Badge>
                            {item.gtmWorkspaceUrl && (
                              <a href={item.gtmWorkspaceUrl} target="_blank" rel="noopener noreferrer" title="Apri in GTM">
                                <ExternalLink className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                              </a>
                            )}
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full text-center py-16">
                    <Plus className="h-12 w-12 text-muted-foreground/40 mb-4" />
                    <p className="text-muted-foreground text-sm">
                      Gli elementi GTM creati o modificati appariranno qui.
                    </p>
                  </div>
                )}
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
