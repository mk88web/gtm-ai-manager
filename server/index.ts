import express from "express";
import session from "express-session";
import { createServer } from "http";
import { setupVite } from "./vite.js";
import { registerRoutes } from "./routes.js";
import { registerAuthRoutes } from "./auth.js";
import { fileURLToPath } from "url";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = createServer(app);

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Session middleware
app.use(session({
  secret: process.env.SESSION_SECRET || "gtm-ai-manager-secret-key",
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false, // set true in production with HTTPS
    maxAge: 24 * 60 * 60 * 1000, // 1 day
    httpOnly: true,
  },
}));

// Request logger
app.use((req, _res, next) => {
  const start = Date.now();
  _res.on("finish", () => {
    const duration = Date.now() - start;
    if (req.path.startsWith("/api") || req.path.startsWith("/auth")) {
      console.log(`${req.method} ${req.path} ${_res.statusCode} ${duration}ms`);
    }
  });
  next();
});

// Register auth routes (OAuth)
registerAuthRoutes(app);

// Register API routes
registerRoutes(app);

const PORT = parseInt(process.env.PORT || "3000", 10);

if (process.env.NODE_ENV === "production") {
  const distPath = path.resolve(__dirname, "..", "dist", "public");
  app.use(express.static(distPath));
  app.use("/{*splat}", (_req, res) => {
    res.sendFile(path.resolve(distPath, "index.html"));
  });
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
} else {
  setupVite(app, server).then(() => {
    server.listen(PORT, "0.0.0.0", () => {
      console.log(`Dev server running on port ${PORT}`);
    });
  });
}
