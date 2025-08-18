/*
 *
 * Helper: `startResultsStaticServer`.
 *
 */
import { createServer } from "http";
import { createReadStream, stat as fsStat } from "fs";
import { promisify } from "util";
import { join, resolve, sep } from "path";
import { createRootFolderInResults } from "@exsys-server/helpers";

const stat = promisify(fsStat);

let serverStarted = false;
let baseUrlCache;

const startResultsStaticServer = async () => {
  if (serverStarted) return baseUrlCache;

  const root = await createRootFolderInResults("public");
  let port = Number(process.env.PUBLIC_RESULTS_PORT || 9095);
  const host = "0.0.0.0";

  const tryPort = async (portToTry) => {
    return new Promise((resolve, reject) => {
      const testServer = createServer();
      testServer.listen(portToTry, host, () => {
        testServer.close(() => resolve(portToTry));
      });
      testServer.on("error", () => {
        if (portToTry < 9100) {
          resolve(tryPort(portToTry + 1));
        } else {
          reject(
            new Error(`No available ports found between ${port} and 9100`)
          );
        }
      });
    });
  };

  try {
    port = await tryPort(port);
  } catch (error) {
    console.warn(
      `Failed to find available port starting from ${port}:`,
      error.message
    );
    // Fallback to a high port number
    port = 9999;
  }

  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURI(req.url || "/").replace(/\?.*$/, "");
      const safePath = urlPath.replace(/^\/+/, "");
      const filePath = resolve(join(root, safePath));

      if (!filePath.startsWith(resolve(root) + sep)) {
        res.statusCode = 403;
        res.end("Forbidden");
        return;
      }

      const statResult = await stat(filePath);

      if (statResult.isDirectory()) {
        res.statusCode = 404;
        res.end("Not Found");
        return;
      }

      const ext = filePath.toLowerCase().split(".").pop();
      const contentType =
        ext === "pdf" ? "application/pdf" : "application/octet-stream";

      res.writeHead(200, { "Content-Type": contentType });
      createReadStream(filePath).pipe(res);
    } catch {
      res.statusCode = 404;
      res.end("Not Found");
    }
  });

  await new Promise((resolveServer, rejectServer) => {
    server.listen(port, host, (err) =>
      err
        ? rejectServer(
            new Error(
              `Failed to start static server on port ${port}: ${err.message}`
            )
          )
        : resolveServer()
    );
    server.on("error", rejectServer);
  });

  serverStarted = true;
  baseUrlCache = process.env.PUBLIC_BASE_URL || `http://localhost:${port}`;
  console.log(
    `Static results server running at: ${baseUrlCache} (serving ${root}) on port ${port}`
  );
  return baseUrlCache;
};

export default startResultsStaticServer;
