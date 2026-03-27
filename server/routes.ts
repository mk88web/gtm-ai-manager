import type { Express, Request, Response } from "express";
import { processNaturalLanguageRequest } from "./openai.js";
import {
  checkGTMConnection,
  createTag,
  createTrigger,
  createVariable,
  createWorkspace,
  listAccounts,
  listContainers,
  publishVersion,
} from "./gtm.js";
import type { ChatRequest, GTMPayload } from "@shared/schema.ts";

// In-memory store for recent GTM items
const recentItems: Array<{
  id: string;
  type: string;
  name: string;
  createdAt: string;
  status: "published" | "draft";
}> = [];

export function registerRoutes(app: Express) {
  // Health check
  app.get("/health", (_req: Request, res: Response) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // GTM connection status
  app.get("/api/gtm/status", async (req: Request, res: Response) => {
    try {
      const accessToken = req.session.accessToken;
      const accountId = req.session.selectedAccountId;
      const containerId = req.session.selectedContainerId;
      const status = await checkGTMConnection(accessToken, accountId, containerId);
      res.json({
        connected: status.connected,
        accountId,
        containerId,
        containerName: status.containerName,
      });
    } catch {
      res.json({ connected: false });
    }
  });

  // List GTM accounts (requires auth)
  app.get("/api/gtm/accounts", async (req: Request, res: Response) => {
    const accessToken = req.session.accessToken;
    if (!accessToken) {
      res.status(401).json({ error: "Non autenticato" });
      return;
    }
    try {
      const accounts = await listAccounts(accessToken, req.session.refreshToken);
      res.json(accounts);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // List GTM containers for an account (requires auth)
  app.get("/api/gtm/containers", async (req: Request, res: Response) => {
    const accessToken = req.session.accessToken;
    if (!accessToken) {
      res.status(401).json({ error: "Non autenticato" });
      return;
    }
    const accountId = req.query.accountId as string;
    if (!accountId) {
      res.status(400).json({ error: "accountId richiesto" });
      return;
    }
    try {
      const containers = await listContainers(accessToken, req.session.refreshToken, accountId);
      res.json(containers);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // Save selected account and container to session
  app.post("/api/gtm/select", (req: Request, res: Response) => {
    const { accountId, containerId } = req.body as {
      accountId: string;
      containerId: string;
    };
    if (!accountId || !containerId) {
      res.status(400).json({ error: "accountId e containerId richiesti" });
      return;
    }
    req.session.selectedAccountId = accountId;
    req.session.selectedContainerId = containerId;
    res.json({ success: true });
  });

  // Get recent GTM items
  app.get("/api/gtm/items", (_req: Request, res: Response) => {
    res.json(recentItems.slice(-20).reverse());
  });

  // AI chat endpoint
  app.post("/api/chat", async (req: Request, res: Response) => {
    try {
      const { message, history } = req.body as ChatRequest;
      if (!message) {
        res.status(400).json({ error: "Message is required" });
        return;
      }
      const result = await processNaturalLanguageRequest(message, history || []);
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // Publish payload to GTM
  app.post("/api/gtm/publish", async (req: Request, res: Response) => {
    try {
      const payload = req.body as GTMPayload;
      if (!payload?.type || !payload?.name) {
        res.status(400).json({ error: "Invalid GTM payload" });
        return;
      }

      const accessToken = req.session.accessToken;
      const accountId = req.session.selectedAccountId;
      const containerId = req.session.selectedContainerId;

      const isConfigured = accessToken && accountId && containerId;
      if (!isConfigured) {
        const item = {
          id: Date.now().toString(),
          type: payload.type,
          name: payload.name,
          createdAt: new Date().toISOString(),
          status: "draft" as const,
        };
        recentItems.push(item);
        res.json({
          success: true,
          item,
          note: "GTM non configurato: elemento salvato in modalità simulazione",
        });
        return;
      }

      const workspaceId = await createWorkspace(
        `AI Manager - ${payload.name}`,
        accessToken,
        accountId,
        containerId
      );

      let result;
      const baseConfig = {
        ...payload.config,
        accountId,
        containerId,
        name: payload.name,
      };
      switch (payload.type) {
        case "tag":
          result = await createTag(workspaceId, baseConfig as any, accessToken, accountId, containerId);
          break;
        case "trigger":
          result = await createTrigger(workspaceId, baseConfig as any, accessToken, accountId, containerId);
          break;
        case "variable":
          result = await createVariable(workspaceId, baseConfig as any, accessToken, accountId, containerId);
          break;
        default:
          throw new Error(`Unsupported payload type: ${payload.type}`);
      }

      const item = {
        id: Date.now().toString(),
        type: payload.type,
        name: payload.name,
        createdAt: new Date().toISOString(),
        status: "published" as const,
      };
      recentItems.push(item);

      res.json({ success: true, item, result });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // Create GTM Tag directly
  app.post("/api/gtm/tags", async (req: Request, res: Response) => {
    try {
      const { workspaceId, tag } = req.body;
      const result = await createTag(
        workspaceId,
        tag,
        req.session.accessToken,
        req.session.selectedAccountId,
        req.session.selectedContainerId
      );
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // Create GTM Trigger directly
  app.post("/api/gtm/triggers", async (req: Request, res: Response) => {
    try {
      const { workspaceId, trigger } = req.body;
      const result = await createTrigger(
        workspaceId,
        trigger,
        req.session.accessToken,
        req.session.selectedAccountId,
        req.session.selectedContainerId
      );
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // Create GTM Variable directly
  app.post("/api/gtm/variables", async (req: Request, res: Response) => {
    try {
      const { workspaceId, variable } = req.body;
      const result = await createVariable(
        workspaceId,
        variable,
        req.session.accessToken,
        req.session.selectedAccountId,
        req.session.selectedContainerId
      );
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // Publish GTM version
  app.post("/api/gtm/publish-version", async (req: Request, res: Response) => {
    try {
      const { workspaceId, version } = req.body;
      const result = await publishVersion(
        workspaceId,
        version,
        req.session.accessToken,
        req.session.selectedAccountId,
        req.session.selectedContainerId
      );
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });
}
