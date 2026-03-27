import { google } from "googleapis";
import type { Express, Request, Response } from "express";

const SCOPES = [
  "https://www.googleapis.com/auth/tagmanager.edit.containers",
  "https://www.googleapis.com/auth/tagmanager.publish",
];

export function createOAuth2Client(accessToken?: string, refreshToken?: string) {
  const client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI || "http://localhost:5000/auth/google/callback"
  );
  if (accessToken) {
    client.setCredentials({ access_token: accessToken, refresh_token: refreshToken });
  }
  return client;
}

export function registerAuthRoutes(app: Express) {
  app.get("/auth/google", (_req: Request, res: Response) => {
    const client = createOAuth2Client();
    const url = client.generateAuthUrl({
      access_type: "offline",
      scope: SCOPES,
      prompt: "consent",
    });
    res.redirect(url);
  });

  app.get("/auth/google/callback", async (req: Request, res: Response) => {
    const code = req.query.code as string;
    if (!code) {
      res.status(400).send("Codice di autorizzazione mancante");
      return;
    }
    try {
      const client = createOAuth2Client();
      const { tokens } = await client.getToken(code);
      req.session.accessToken = tokens.access_token ?? undefined;
      req.session.refreshToken = tokens.refresh_token ?? undefined;
      res.redirect("/");
    } catch (error) {
      console.error("OAuth callback error:", error);
      res.status(500).send("Autenticazione fallita");
    }
  });

  app.post("/auth/logout", (req: Request, res: Response) => {
    req.session.destroy(() => {
      res.json({ success: true });
    });
  });

  app.get("/api/auth/status", (req: Request, res: Response) => {
    res.json({
      authenticated: !!req.session.accessToken,
      selectedAccountId: req.session.selectedAccountId,
      selectedContainerId: req.session.selectedContainerId,
    });
  });
}
