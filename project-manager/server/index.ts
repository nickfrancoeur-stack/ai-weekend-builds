import express, { type NextFunction, type Request, type Response } from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projects } from "./routes/projects.ts";
import { reports } from "./routes/reports.ts";
import { tasks } from "./routes/tasks.ts";
import { HttpError } from "./util.ts";

const app = express();
app.use(express.json());

app.use("/api", projects, tasks, reports);
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

// Production: serve the built front end
if (process.env.NODE_ENV === "production") {
  const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
  app.use(express.static(dist));
  app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const code = err instanceof HttpError ? err.status : 500;
  if (code === 500) console.error(err);
  res.status(code).json({ error: code === 500 ? "Something went wrong" : err.message });
});

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
