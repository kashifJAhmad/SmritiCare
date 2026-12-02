import fs from "node:fs";
import path from "node:path";

import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@prisma/client";

function loadDatabaseCaCertificate(): string {
  const pemPath = path.resolve(process.cwd(), "certs", "ca.pem");
  if (fs.existsSync(pemPath)) {
    return fs.readFileSync(pemPath, "utf8");
  }

  const base64Path = path.resolve(process.cwd(), "certs", "ca-base64.txt");
  const encoded = fs.readFileSync(base64Path, "utf8").replace(/\s+/g, "");
  const certificate = Buffer.from(encoded, "base64").toString("utf8");
  if (!certificate.includes("-----BEGIN CERTIFICATE-----")) {
    throw new Error(`Invalid database CA certificate at ${base64Path}`);
  }
  return certificate;
}

const databaseSsl = process.env.DATABASE_SSL === "true"
  ? { ca: loadDatabaseCaCertificate(), rejectUnauthorized: true }
  : undefined;

const adapter = new PrismaMariaDb({
  host: process.env.DATABASE_HOST || "localhost",
  port: Number(process.env.DATABASE_PORT) || 3306,
  user: process.env.DATABASE_USER || "root",
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME || "smriticcare",

  // Verify the database using the PEM file or the tracked base64 CA fallback.
  ssl: databaseSsl,

  connectionLimit: 5,
  acquireTimeout: 30000,
  connectTimeout: 10000,
});

export const prisma = new PrismaClient({
  adapter,
});
