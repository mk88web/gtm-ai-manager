import { build } from "esbuild";
import { execSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");

// Build client with Vite
console.log("Building client...");
execSync("npx vite build", { cwd: root, stdio: "inherit" });

// Build server with esbuild
console.log("Building server...");
await build({
  entryPoints: [path.join(root, "server/index.ts")],
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: path.join(root, "dist/index.cjs"),
  external: ["vite", "@vitejs/plugin-react"],
  packages: "external",
});

console.log("Build complete!");
