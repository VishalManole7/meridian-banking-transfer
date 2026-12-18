import "dotenv/config";
import { createDatabase } from "./client.js";
import { ensureSchema } from "./schema.js";
import { seedIfEmpty } from "./seed.js";

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const usePglite = process.env.USE_PGLITE === "true" || !databaseUrl;
  const db = createDatabase({
    databaseUrl,
    usePglite,
    pgliteDataDir: usePglite ? ".pglite" : undefined,
  });

  await ensureSchema(db);
  const seeded = await seedIfEmpty(db);
  console.log(seeded ? "Database seeded." : "Database already has accounts.");
  await db.close();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
