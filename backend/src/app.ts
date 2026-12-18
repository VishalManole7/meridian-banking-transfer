import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import type { Database } from "./db/types.js";
import { AppError } from "./errors.js";
import { createApiRouter } from "./routes/api.js";

export interface AppOptions {
  corsOrigin?: string;
}

export function createApp(db: Database, options: AppOptions = {}) {
  const app = express();

  const allowedOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? "*";

  app.use(helmet());
  app.use(
    cors({
      origin:
        allowedOrigin === "*"
          ? true
          : allowedOrigin.split(",").map((s) => s.trim()),
      credentials: false,
    })
  );
  app.use(express.json({ limit: "64kb" }));

  app.use("/api", createApiRouter(db));

  app.use((_req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  app.use(
    (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      if (err instanceof AppError) {
        res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
        });
        return;
      }

      if (
        err instanceof SyntaxError &&
        "status" in err &&
        (err as { status?: number }).status === 400
      ) {
        res.status(400).json({ error: "Malformed JSON request body" });
        return;
      }

      console.error("Unhandled error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  );

  return app;
}
