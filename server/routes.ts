import type { Express, Request, Response } from "express";
import { processNaturalLanguageRequest } from "./openai.js";
import { checkGTMConnection, createTag, createTrigger, createVariable, createWorkspace, publishVersion, listAccounts, listContainers } from "./gtm.js";
import { getSessionToken, getSessionContainer } from "./auth.js";
import type { ChatRequest, GTMPayload } from "@shared/schema.ts";

// Normalize AI-generated GTM config to match GTM API v2 exact format
function normalizeGTMConfig(payloadType: string, config: Record<string, unknown>): Record<string, unknown> {
  const normalized = { ...config };

  // Normalize tag types
  const tagTypeMap: Record<string, string> = {
    "HTML": "html", "custom_html": "html", "customhtml": "html",
    "GA4_EVENT": "gaawe", "ga4": "gaawe", "ga4_event": "gaawe",
    "GAAWE": "gaawe",
    "UA": "ua", "google_analytics": "ua", "universal_analytics": "ua",
  };

  // Normalize trigger types
  const triggerTypeMap: Record<string, string> = {
    "PAGE_VIEW": "pageview", "PAGEVIEW": "pageview",
    "CLICK_ELEMENT": "linkClick", "click_element": "linkClick", "LINK_CLICK": "linkClick",
    "FORM_SUBMIT": "formSubmit", "FORM_SUBMISSION": "formSubmit",
    "CLICK": "click",
  };

  // Normalize variable types
  const varTypeMap: Record<string, string> = {
    "DATA_LAYER_VARIABLE": "v", "datalayer": "v", "dataLayer": "v",
    "JAVASCRIPT": "jsm", "js": "jsm", "javascript": "jsm",
    "URL": "u", "url": "u",
    "CONSTANT": "c", "constant": "c",
  };

  if (normalized.type && typeof normalized.type === "string") {
    const t = normalized.type as string;
    if (payloadType === "tag") normalized.type = tagTypeMap[t] || t.toLowerCase();
    else if (payloadType === "trigger") normalized.type = triggerTypeMap[t] || t.toLowerCase();
    else if (payloadType === "variable") normalized.type = varTypeMap[t] || t.toLowerCase();
  }

  return normalized;
}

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
  app.get("/api/gtm/status", async (req: Request, res: Response) => {
    try {
      const token = getSessionToken(req);
      const container = getSessionContainer(req);
      if (!token || !container) {
        return res.json({ connected: false, reason: "not_authenticated" });
      }
      const status = await checkGTMConnection(token, container.accountId, container.containerId);
      res.json({ connected: status.connected, containerName: status.containerName, ...container });
    } catch (error) {
      res.json({ connected: false });
    }
  });

  // List GTM accounts
  app.get("/api/gtm/accounts", async (req: Request, res: Response) => {
    try {
      const token = getSessionToken(req);
      if (!token) return res.status(401).json({ error: "Not authenticated" });
      const accounts = await listAccounts(token);
      res.json(accounts);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // List GTM containers for an account
  app.get("/api/gtm/containers", async (req: Request, res: Response) => {
    try {
      const token = getSessionToken(req);
      if (!token) return res.status(401).json({ error: "Not authenticated" });
      const { accountId } = req.query as { accountId: string };
      if (!accountId) return res.status(400).json({ error: "accountId required" });
      const containers = await listContainers(token, accountId);
      res.json(containers);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // Get recent GTM items
  app.get("/api/gtm/items", (_req, res) => {
    res.json(recentItems.slice(-20).reverse());
  });

  // AI chat endpoint
  app.post("/api/chat", async (req: Request, res: Response) => {
    try {
      const { message, history } = req.body as ChatRequest;
      if (!message) return res.status(400).json({ error: "Message is required" });
      const result = await processNaturalLanguageRequest(message, history || []);
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });

  // Publish multiple payloads in sequence (trigger first, then tag with resolved ID)
  app.post("/api/gtm/publish-batch", async (req: Request, res: Response) => {
    try {
      const { payloads } = req.body as { payloads: GTMPayload[] };
      if (!Array.isArray(payloads) || payloads.length === 0) {
        return res.status(400).json({ error: "payloads array required" });
      }

      const token = getSessionToken(req);
      const container = getSessionContainer(req);

      if (!token || !container) {
        // Simulate
        const items = payloads.map((p) => ({
          id: Date.now().toString() + Math.random(),
          type: p.type,
          name: p.name,
          createdAt: new Date().toISOString(),
          status: "draft" as const,
        }));
        items.forEach((i) => recentItems.push(i));
        return res.json({ success: true, items, note: "Modalità simulazione" });
      }

      const { accountId, containerId } = container;
      const workspaceId = await createWorkspace(token, accountId, containerId, `AI Batch - ${payloads.map(p => p.name).join(", ")}`);

      // Map to hold created trigger IDs by index in the payloads array
      const createdTriggerIds: Record<number, string> = {};
      const results: unknown[] = [];

      for (let i = 0; i < payloads.length; i++) {
        const payload = payloads[i];

        // Resolve {{TRIGGER_N_ID}} placeholders in config
        let configStr = JSON.stringify(payload.config);
        configStr = configStr.replace(/\{\{TRIGGER_(\d+)_ID\}\}/g, (_match, idx) => {
          const triggerId = createdTriggerIds[Number(idx)];
          if (!triggerId) throw new Error(`Trigger ${idx} non ancora creato`);
          return triggerId;
        });
        const resolvedConfig = JSON.parse(configStr) as Record<string, unknown>;
        const normalizedConfig = normalizeGTMConfig(payload.type, resolvedConfig);

        console.log(`[GTM batch] step ${i} type=${payload.type} name=${payload.name}`);

        let result: unknown;
        switch (payload.type) {
          case "trigger": {
            result = await createTrigger(token, accountId, containerId, workspaceId, { ...normalizedConfig, name: payload.name } as any);
            const r = result as { triggerId?: string };
            if (r.triggerId) createdTriggerIds[i] = r.triggerId;
            break;
          }
          case "tag":
            result = await createTag(token, accountId, containerId, workspaceId, { ...normalizedConfig, name: payload.name } as any);
            break;
          case "variable":
            result = await createVariable(token, accountId, containerId, workspaceId, { ...normalizedConfig, name: payload.name } as any);
            break;
          default:
            throw new Error(`Unsupported type: ${payload.type}`);
        }
        results.push(result);

        const item = {
          id: Date.now().toString() + i,
          type: payload.type,
          name: payload.name,
          createdAt: new Date().toISOString(),
          status: "draft" as const,
          workspaceId,
          gtmWorkspaceUrl: `https://tagmanager.google.com/#/container/accounts/${accountId}/containers/${containerId}/workspaces/${workspaceId}`,
        };
        recentItems.push(item);
      }

      const gtmWorkspaceUrl = `https://tagmanager.google.com/#/container/accounts/${accountId}/containers/${containerId}/workspaces/${workspaceId}`;
      res.json({ success: true, workspaceId, gtmWorkspaceUrl, results });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      if (msg.startsWith("WORKSPACE_ALL_SUBMITTED:")) {
        return res.status(409).json({ error: msg.replace("WORKSPACE_ALL_SUBMITTED: ", "") });
      }
      res.status(500).json({ error: msg });
    }
  });

  // Publish payload to GTM
  app.post("/api/gtm/publish", async (req: Request, res: Response) => {
    try {
      const payload = req.body as GTMPayload;
      if (!payload?.type || !payload?.name) {
        return res.status(400).json({ error: "Invalid GTM payload" });
      }

      const token = getSessionToken(req);
      const container = getSessionContainer(req);

      if (!token || !container) {
        // Simulate success without GTM credentials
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
          note: "Non autenticato con GTM: elemento salvato in modalità simulazione",
        });
      }

      const { accountId, containerId } = container;
      const workspaceId = await createWorkspace(token, accountId, containerId, `AI Manager - ${payload.name}`);
      const normalizedConfig = normalizeGTMConfig(payload.type, payload.config as Record<string, unknown>);

      console.log("[GTM publish] workspaceId:", workspaceId, "type:", payload.type, "config:", JSON.stringify(normalizedConfig));

      // Helper: try create, if duplicate name retry with timestamp suffix
      const tryCreate = async (name: string, attempt = 0): Promise<unknown> => {
        const finalName = attempt === 0 ? name : `${name} (${attempt})`;
        try {
          switch (payload.type) {
            case "tag":
              return await createTag(token, accountId, containerId, workspaceId, { ...normalizedConfig, name: finalName } as any);
            case "trigger":
              return await createTrigger(token, accountId, containerId, workspaceId, { ...normalizedConfig, name: finalName } as any);
            case "variable":
              return await createVariable(token, accountId, containerId, workspaceId, { ...normalizedConfig, name: finalName } as any);
            default:
              throw new Error(`Unsupported payload type: ${payload.type}`);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "";
          if (msg.includes("duplicate name") && attempt < 5) {
            console.warn(`[GTM] Duplicate name "${finalName}", retrying as attempt ${attempt + 1}`);
            return tryCreate(name, attempt + 1);
          }
          throw err;
        }
      };

      const result = await tryCreate(payload.name);

      const gtmWorkspaceUrl = `https://tagmanager.google.com/#/container/accounts/${accountId}/containers/${containerId}/workspaces/${workspaceId}`;

      const item = {
        id: Date.now().toString(),
        type: payload.type,
        name: payload.name,
        createdAt: new Date().toISOString(),
        status: "draft" as const,
        workspaceId,
        gtmWorkspaceUrl,
      };
      recentItems.push(item);
      res.json({ success: true, item, result, workspaceId, gtmWorkspaceUrl });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      // Check if it's the "all submitted" workspace error — return 409 with clear message
      if (msg.startsWith("WORKSPACE_ALL_SUBMITTED:")) {
        return res.status(409).json({ error: msg.replace("WORKSPACE_ALL_SUBMITTED: ", "") });
      }
      res.status(500).json({ error: msg });
    }
  });

  // Publish GTM workspace version (makes changes live)
  app.post("/api/gtm/publish-version", async (req: Request, res: Response) => {
    try {
      const { workspaceId, versionName } = req.body as { workspaceId: string; versionName?: string };
      const token = getSessionToken(req);
      const container = getSessionContainer(req);
      if (!token || !container) return res.status(401).json({ error: "Non autenticato" });
      if (!workspaceId) return res.status(400).json({ error: "workspaceId required" });

      const { accountId, containerId } = container;
      const result = await publishVersion(token, accountId, containerId, workspaceId, {
        name: versionName || `Versione AI ${new Date().toLocaleDateString("it-IT")}`,
        notes: "Pubblicato da GTM AI Manager",
      });
      const versionData = result as { containerVersion?: { containerVersionId: string } };
      const versionId = versionData.containerVersion?.containerVersionId;
      const gtmVersionUrl = `https://tagmanager.google.com/#/container/accounts/${accountId}/containers/${containerId}/versions/${versionId}`;
      res.json({ success: true, versionId, gtmVersionUrl });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      res.status(500).json({ error: msg });
    }
  });
}
