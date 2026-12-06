import { execSync } from "node:child_process";

const directUrl =
  process.env.DATABASE_URL_UNPOOLED?.trim() || process.env.DATABASE_URL?.trim();

if (!directUrl) {
  console.log("[db-sync] No DATABASE_URL configured; skipping prisma db push.");
  process.exit(0);
}

console.log("[db-sync] Syncing Prisma schema to PostgreSQL...");
execSync("npx prisma db push --skip-generate --accept-data-loss", {
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: directUrl,
  },
});
console.log("[db-sync] Prisma schema is in sync.");
