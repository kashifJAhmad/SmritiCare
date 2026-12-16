const { spawnSync } = require("node:child_process");
const path = require("node:path");
const dotenv = require("dotenv");
const { validateStagingEnv } = require("./start-staging.cjs");

const backendRoot = path.resolve(__dirname, "..");
const envPath = path.join(backendRoot, ".env.staging");
const loaded = dotenv.config({ path: envPath, override: true, quiet: true });
if (loaded.error) {
  console.error("Staging migration blocked: backend/.env.staging could not be loaded.");
  process.exit(1);
}
const errors = validateStagingEnv(process.env);
if (errors.length) {
  console.error("Staging migration blocked. Fix these configuration items; values are intentionally not printed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

process.env.DOTENV_CONFIG_PATH = envPath;
const prismaCli = path.join(backendRoot, "node_modules", "prisma", "build", "index.js");
const result = spawnSync(process.execPath, [prismaCli, "migrate", "deploy"], {
  cwd: backendRoot,
  env: process.env,
  stdio: "inherit",
});
if (result.error) {
  console.error("Could not start the Prisma staging migration command.");
  process.exit(1);
}
process.exitCode = result.status ?? 1;
