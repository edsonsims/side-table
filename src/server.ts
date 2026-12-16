import { addVoiceRoutes } from "./voice";
import { attachRealtime, useRelay } from "./montreal/realtime";
import { startLocalConcierge } from "./montreal/worker";
import { addMontreal } from "./montreal/api";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";

export function buildApp() {
  const app = express();
  addVoiceRoutes(app);
  addMontreal(app);
  app.get(["/", "/montreal"], (_req, res) =>
    res.sendFile(path.join(__dirname, "..", "public", "montreal.html")),
  );
  app.use(express.static(path.join(__dirname, "..", "public")));
  app.get("/health", (_req, res) => res.json({ ok: true }));
  // Express 5 forwards rejected promises from async handlers here.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: "internal error" });
  });
  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 4173);
  const host = process.env.BIND_HOST || "127.0.0.1";
  const app = buildApp();
  function listen(port: number) {
    const server = app.listen({ port, host }, (error) => {
      if (
        (error as NodeJS.ErrnoException)?.code === "EADDRINUSE" &&
        host === "127.0.0.1" &&
        process.env.MONTREAL_AUTO_PORT === "1" &&
        port > 0
      ) {
        listen(0);
        return;
      }
      if (error) {
        console.error(`Side Table could not start. ${error.message}`);
        process.exitCode = 1;
        return;
      }
      const bound = server.address();
      if (host === "127.0.0.1") {
        attachRealtime(server);
        if (!useRelay()) void startLocalConcierge(server);
      }
      console.log(
        `Side Table · http://${host || "localhost"}:${bound && typeof bound === "object" ? bound.port : port}/montreal`,
      );
    });
  }
  listen(port);
}
