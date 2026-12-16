const assert = require("node:assert/strict");
const { validateStagingEnv } = require("../scripts/start-staging.cjs");

const safeConfig = {
  NODE_ENV: "staging",
  STAGING_SUPABASE_PROJECT_REF: "stageproject123",
  DATABASE_URL: "postgresql://postgres.stageproject123:example-only@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres",
  DIRECT_URL: "postgresql://postgres:example-only@db.stageproject123.supabase.co:5432/postgres",
  JWT_SECRET: "staging-only-placeholder-secret-that-is-not-used",
  AWS_REGION: "ap-south-1",
  S3_BUCKET_NAME: "smriticcare-staging-example",
  CORS_ORIGINS: "https://smriticare-staging.example.invalid",
  BACKEND_PUBLIC_URL: "https://api-staging.example.invalid",
};

assert.deepEqual(validateStagingEnv(safeConfig), []);
assert(validateStagingEnv({ ...safeConfig, S3_BUCKET_NAME: "smriticcare-private-files-kashif-2026-2" }).some(error => error.includes("production bucket")));
assert(validateStagingEnv({ ...safeConfig, DATABASE_URL: safeConfig.DATABASE_URL.replace("stageproject123", "yzqxcbfglacrqaoyeoef"), STAGING_SUPABASE_PROJECT_REF: "yzqxcbfglacrqaoyeoef" }).some(error => error.includes("production Supabase project")));
assert(validateStagingEnv({ ...safeConfig, CORS_ORIGINS: "*" }).some(error => error.includes("CORS_ORIGINS")));
assert(validateStagingEnv({ ...safeConfig, DIRECT_URL: "<fill-me>" }).some(error => error.includes("DIRECT_URL")));
console.log("PASS staging preflight accepts separate placeholder staging resources");
console.log("PASS staging preflight rejects production Supabase, production S3, wildcard CORS, and placeholders");
