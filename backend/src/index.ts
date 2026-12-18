import "dotenv/config";
import { createApp } from "./app.js";
import { createDatabase } from "./db/client.js";
import { ensureSchema } from "./db/schema.js";
import { seedIfEmpty } from "./db/seed.js";

async function start(): Promise<void> {
  const port = Number(process.env.PORT ?? 4000);
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const usePglite =
    process.env.USE_PGLITE === "true" || !databaseUrl;

  const db = createDatabase({
    databaseUrl,
    usePglite,
    pgliteDataDir: usePglite ? ".pglite" : undefined,
  });

  await ensureSchema(db);
  const seeded = await seedIfEmpty(db);
  if (seeded) {
    console.log("Seeded initial sample accounts and transactions.");
  }

  const app = createApp(db);

  const server = app.listen(port, () => {
    console.log(
      `Banking Transfer API listening on http://localhost:${port} (db: ${db.dialect})`
    );
  });

  const shutdown = async () => {
    console.log("Shutting down gracefully...");
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
