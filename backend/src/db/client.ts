import { Pool, type PoolConfig } from "pg";
import { PGlite } from "@electric-sql/pglite";
import type { Database, DbClient, QueryResult, QueryResultRow } from "./types.js";

class PostgresDatabase implements Database {
  public readonly dialect = "postgres" as const;
  private readonly pool: Pool;

  constructor(connectionString: string, useSsl: boolean) {
    const config: PoolConfig = {
      connectionString,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      max: 20,
      idleTimeoutMillis: 30000,
    };
    this.pool = new Pool(config);
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: unknown[] = []
  ): Promise<QueryResult<T>> {
    const result = await this.pool.query<T>(text, params);
    return { rows: result.rows, rowCount: result.rowCount };
  }

  async withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const wrapped: DbClient = {
        query: async <R extends QueryResultRow = QueryResultRow>(
          text: string,
          params: unknown[] = []
        ): Promise<QueryResult<R>> => {
          const res = await client.query<R>(text, params);
          return { rows: res.rows, rowCount: res.rowCount };
        },
      };
      const output = await fn(wrapped);
      await client.query("COMMIT");
      return output;
    } catch (err) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Ignore rollback errors if connection was lost
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

/**
 * Embedded PostgreSQL (PGlite) adapter with an async mutex so concurrent
 * transactions execute serially against the single WASM Postgres instance.
 */
class PgliteDatabase implements Database {
  public readonly dialect = "pglite" as const;
  private readonly db: PGlite;
  private queue: Promise<void> = Promise.resolve();

  constructor(dataDir?: string) {
    this.db = dataDir ? new PGlite(dataDir) : new PGlite();
  }

  private async enqueue<T>(task: () => Promise<T>): Promise<T> {
    const prev = this.queue;
    let release!: () => void;
    this.queue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await task();
    } finally {
      release();
    }
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: unknown[] = []
  ): Promise<QueryResult<T>> {
    return this.enqueue(async () => {
      const result = await this.db.query<T>(text, params);
      return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
    });
  }

  async withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
    return this.enqueue(async () => {
      await this.db.query("BEGIN");
      const wrapped: DbClient = {
        query: async <R extends QueryResultRow = QueryResultRow>(
          text: string,
          params: unknown[] = []
        ): Promise<QueryResult<R>> => {
          const res = await this.db.query<R>(text, params);
          return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
        },
      };
      try {
        const output = await fn(wrapped);
        await this.db.query("COMMIT");
        return output;
      } catch (err) {
        try {
          await this.db.query("ROLLBACK");
        } catch {
          // Ignore rollback errors
        }
        throw err;
      }
    });
  }

  async close(): Promise<void> {
    await this.db.close();
  }
}

export interface CreateDatabaseOptions {
  databaseUrl?: string;
  usePglite?: boolean;
  pgliteDataDir?: string;
  pgSsl?: boolean;
}

export function createDatabase(options: CreateDatabaseOptions = {}): Database {
  const usePglite =
    options.usePglite ??
    (process.env.USE_PGLITE === "true" || !options.databaseUrl);

  if (!usePglite && options.databaseUrl) {
    const ssl = options.pgSsl ?? process.env.PGSSL === "true";
    return new PostgresDatabase(options.databaseUrl, ssl);
  }

  return new PgliteDatabase(options.pgliteDataDir);
}
