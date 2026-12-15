import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const publicDir = fileURLToPath(new URL("./public/", import.meta.url));
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};
export function createServer() {
  return http.createServer(async (req, res) => {
    const respond = (status, body, type = "text/plain; charset=utf-8") => {
      res.writeHead(status, {
        "Content-Type": type,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      });
      res.end(body);
    };
    try {
      const url = new URL(req.url, "http://localhost");
      if (req.method !== "GET" && req.method !== "HEAD")
        return respond(405, "Metodo non consentito", "text/plain");
      const relative = decodeURIComponent(
        url.pathname === "/" ? "/index.html" : url.pathname,
      );
      const path = resolve(publicDir, `.${relative}`);
      if (
        !path.startsWith(publicDir.endsWith(sep) ? publicDir : publicDir + sep)
      )
        return respond(404, "Non trovato", "text/plain");
      const data = await readFile(path);
      return respond(
        200,
        req.method === "HEAD" ? "" : data,
        types[extname(path)] || "application/octet-stream",
      );
    } catch {
      respond(404, "Non trovato", "text/plain");
    }
  });
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  createServer().listen(Number(process.env.PORT || 4173), "127.0.0.1", () =>
    console.log(`Espresso Lab: http://localhost:${process.env.PORT || 4173}`),
  );
