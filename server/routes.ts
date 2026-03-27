import type { Express } from "express";
import { processNaturalLanguageRequest } from "./openai.js";
import { checkGTMConnection, createTag, createTrigger, createVariable, createWorkspace, publishVersion } from "./gtm.js";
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
  app.get("/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // GTM connection status
  app.get("/api/gtm/status", async (_req, res) => {
    try {
      const status = await checkGTMConnection();
      res.json({
        connected: status.connected,
        accountId: process.env.GTM_ACCOUNT_ID,
        containerId: process.env.GTM_CONTAINER_ID,
        containerName: status.containerName,
      });
    } catch (error) {
      res.json({ connected: false });
    }
  });

  // Get recent GTM items
  app.get("/api/gtm/items", (_req, res) => {
    res.json(recentItems.slice(-20).reverse());
  });

  // AI chat endpoint
  app.post("/api/chat", async (req, res) => {
    try {
      const { message, history } = req.body as ChatRequest;
      if (!message) {
        return res.status(400).json({ error: "Message is required" });
      }
      const result = await processNaturalLanguageRequest(message, history || []);
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // Publish payload to GTM
  app.post("/api/gtm/publish", async (req, res) => {
    try {
      const payload = req.body as GTMPayload;
      if (!payload?.type || !payload?.name) {
        return res.status(400).json({ error: "Invalid GTM payload" });
      }

      const isConfigured = process.env.GTM_ACCESS_TOKEN && process.env.GTM_ACCOUNT_ID && process.env.GTM_CONTAINER_ID;
      if (!isConfigured) {
        // Simulate success in dev mode without real GTM credentials
        const item = {
          id: Date.now().toString(),
          type: payload.type,
          name: payload.name,
          createdAt: new Date().toISOString(),
          status: "draft" as const,
        };
        recentItems.push(item);
        return res.json({
          success: true,
          item,
          note: "GTM non configurato: elemento salvato in modalità simulazione",
        });
      }

      // Create workspace, publish to GTM
      const workspaceId = await createWorkspace(`AI Manager - ${payload.name}`);
      let result;
      switch (payload.type) {
        case "tag":
          result = await createTag(workspaceId, { ...payload.config, accountId: process.env.GTM_ACCOUNT_ID!, containerId: process.env.GTM_CONTAINER_ID!, name: payload.name } as any);
          break;
        case "trigger":
          result = await createTrigger(workspaceId, { ...payload.config, accountId: process.env.GTM_ACCOUNT_ID!, containerId: process.env.GTM_CONTAINER_ID!, name: payload.name } as any);
          break;
        case "variable":
          result = await createVariable(workspaceId, { ...payload.config, accountId: process.env.GTM_ACCOUNT_ID!, containerId: process.env.GTM_CONTAINER_ID!, name: payload.name } as any);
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
  app.post("/api/gtm/tags", async (req, res) => {
    try {
      const { workspaceId, tag } = req.body;
      const result = await createTag(workspaceId, tag);
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // Create GTM Trigger directly
  app.post("/api/gtm/triggers", async (req, res) => {
    try {
      const { workspaceId, trigger } = req.body;
      const result = await createTrigger(workspaceId, trigger);
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // Create GTM Variable directly
  app.post("/api/gtm/variables", async (req, res) => {
    try {
      const { workspaceId, variable } = req.body;
      const result = await createVariable(workspaceId, variable);
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // Publish GTM version
  app.post("/api/gtm/publish-version", async (req, res) => {
    try {
      const { workspaceId, version } = req.body;
      const result = await publishVersion(workspaceId, version);
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });
}
