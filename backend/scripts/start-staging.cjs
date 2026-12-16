const { spawn } = require("node:child_process");
const path = require("node:path");
const dotenv = require("dotenv");

const backendRoot = path.resolve(__dirname, "..");
const envPath = path.join(backendRoot, ".env.staging");
const loaded = dotenv.config({ path: envPath, override: true, quiet: true });

function validateStagingEnv(env) {
  const errors = [];
  const productionProjectRef = "yzqxcbfglacrqaoyeoef";
  const productionBucket = "smriticcare-private-files-kashif-2026-2";
  const required = ["DATABASE_URL", "DIRECT_URL", "STAGING_SUPABASE_PROJECT_REF", "JWT_SECRET", "AWS_REGION", "S3_BUCKET_NAME", "CORS_ORIGINS", "BACKEND_PUBLIC_URL"];

  for (const key of required) {
    if (!env[key] || env[key].includes("<") || env[key].includes(">")) errors.push(`${key} must be configured in backend/.env.staging.`);
  }
  if (env.NODE_ENV !== "staging") errors.push("NODE_ENV must be exactly staging.");
  if ((env.JWT_SECRET || "").length < 32) errors.push("JWT_SECRET must be a unique staging secret of at least 32 characters.");
  if ((env.S3_BUCKET_NAME || "") === productionBucket) errors.push("S3_BUCKET_NAME must not be the production bucket.");
  if (env.S3_BUCKET_NAME && !/^smriticcare-staging-[a-z0-9-]+$/.test(env.S3_BUCKET_NAME)) errors.push("S3_BUCKET_NAME must use the dedicated smriticcare-staging-... bucket name.");
  if ((env.CORS_ORIGINS || "").includes("*") || (env.CORS_ORIGINS || "").includes("smriti-care-pi.vercel.app")) errors.push("CORS_ORIGINS must contain only staging web origins; wildcard and production web origins are rejected.");

  const projectRef = env.STAGING_SUPABASE_PROJECT_REF || "";
  if (projectRef === productionProjectRef) errors.push("STAGING_SUPABASE_PROJECT_REF identifies the production Supabase project.");
  for (const key of ["DATABASE_URL", "DIRECT_URL"]) {
    if (!env[key]) continue;
    try {
      const url = new URL(env[key]);
      const identity = `${url.hostname}/${decodeURIComponent(url.username)}`.toLowerCase();
      if (identity.includes(productionProjectRef)) errors.push(`${key} identifies the production Supabase project.`);
      if (!projectRef || !identity.includes(projectRef.toLowerCase())) errors.push(`${key} does not identify STAGING_SUPABASE_PROJECT_REF.`);
      if (!url.protocol.startsWith("postgres")) errors.push(`${key} must use a PostgreSQL URL.`);
    } catch {
      errors.push(`${key} is not a valid PostgreSQL URL.`);
    }
  }
  if ((env.BACKEND_PUBLIC_URL || "").includes("smriticare-api.duckdns.org")) errors.push("BACKEND_PUBLIC_URL must not point to the production API.");
  return errors;
}

if (require.main === module) {
  if (loaded.error) {
    console.error("Staging startup blocked: backend/.env.staging could not be loaded.");
    process.exit(1);
  }
  const errors = validateStagingEnv(process.env);
  if (errors.length) {
    console.error("Staging startup blocked. Fix these configuration items; values are intentionally not printed:");
    for (const error of errors) console.error(`- ${error}`);
    process.exit(1);
  }
  if (process.argv.includes("--check")) {
    console.log("Staging configuration passed isolation checks. No credentials were displayed and no database or AWS request was made.");
    process.exit(0);
  }
  process.env.PORT = process.env.PORT || "5001";
  process.env.HOST = process.env.HOST || "127.0.0.1";
  const child = spawn(process.execPath, [path.join(backendRoot, "dist", "server.js")], {
    cwd: backendRoot,
    env: process.env,
    stdio: "inherit",
  });
  child.on("error", () => {
    console.error("Could not start the staging backend process.");
    process.exitCode = 1;
  });
  child.on("exit", (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    else process.exitCode = code ?? 1;
  });
}

module.exports = { validateStagingEnv };
