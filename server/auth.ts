import { google } from "googleapis";
import type { Express, Request, Response } from "express";

export function createOAuthClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || "http://localhost:3000/auth/google/callback";
  if (!clientId || !clientSecret) {
    throw new Error("GOOGLE_CLIENT_ID o GOOGLE_CLIENT_SECRET mancanti nel .env");
  }
  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

export function registerAuthRoutes(app: Express) {
  // Start OAuth flow
  app.get("/auth/google", (_req: Request, res: Response) => {
    const oauth2Client = createOAuthClient();
    const url = oauth2Client.generateAuthUrl({
      access_type: "offline",
      prompt: "consent",
      scope: [
        "https://www.googleapis.com/auth/tagmanager.edit.containers",
        "https://www.googleapis.com/auth/tagmanager.publish",
        "https://www.googleapis.com/auth/tagmanager.readonly",
        "https://www.googleapis.com/auth/userinfo.email",
        "openid",
      ],
    });
    res.redirect(url);
  });

  // OAuth callback
  app.get("/auth/google/callback", async (req: Request, res: Response) => {
    const { code, error } = req.query as { code?: string; error?: string };
    if (error || !code) {
      return res.redirect(`/?error=${error || "no_code"}`);
    }
    try {
      const oauth2Client = createOAuthClient();
      const { tokens } = await oauth2Client.getToken(code);
      // Store tokens in session
      (req.session as any).tokens = tokens;
      (req.session as any).authenticated = true;
      req.session.save(() => res.redirect("/"));
    } catch (err) {
      console.error("OAuth callback error:", err);
      res.redirect("/?error=oauth_failed");
    }
  });

  // Auth status
  app.get("/api/auth/status", (req: Request, res: Response) => {
    const session = req.session as any;
    if (session?.authenticated && session?.tokens?.access_token) {
      res.json({
        authenticated: true,
        selectedAccountId: session.selectedAccountId,
        selectedContainerId: session.selectedContainerId,
        selectedContainerName: session.selectedContainerName,
      });
    } else {
      res.json({ authenticated: false });
    }
  });

  // Select account/container
  app.post("/api/gtm/select", (req: Request, res: Response) => {
    const { accountId, containerId, containerName } = req.body;
    const session = req.session as any;
    session.selectedAccountId = accountId;
    session.selectedContainerId = containerId;
    session.selectedContainerName = containerName;
    req.session.save(() => res.json({ success: true }));
  });

  // Logout
  app.post("/auth/logout", (req: Request, res: Response) => {
    req.session.destroy(() => res.json({ success: true }));
  });
}

export function getSessionToken(req: Request): string | null {
  const session = req.session as any;
  return session?.tokens?.access_token || null;
}

export function getSessionContainer(req: Request): { accountId: string; containerId: string } | null {
  const session = req.session as any;
  if (session?.selectedAccountId && session?.selectedContainerId) {
    return { accountId: session.selectedAccountId, containerId: session.selectedContainerId };
  }
  return null;
}
