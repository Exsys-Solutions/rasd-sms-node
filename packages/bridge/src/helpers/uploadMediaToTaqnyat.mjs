// uploadMediaToTaqnyat.mjs
/*
 * Axios-first upload with optional cURL fallback.
 * - Sends multipart with a fixed Content-Length (no chunked encoding)
 * - Keeps Ghostscript optimization and temp cleanup
 * - Returns { mediaId, filename }
 */

import axios from "axios";
import FormData from "form-data";
import { writeFile, readFile, unlink, stat, mkdir } from "fs/promises";
import { createReadStream } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import http from "node:http";
import https from "node:https";

import getRemoteFilePathData from "./getRemoteFilePathData.mjs";
import optimizePdfWithGhostscript from "./optimizePdfWithGhostscript.mjs";
import { COMPANY_API_URLS } from "../constants.mjs";

const httpAgent = new http.Agent({ keepAlive: false });
const httpsAgent = new https.Agent({ keepAlive: false });

const sanitizeFilename = (name) =>
  String(name || "file.pdf")
    .replace(/[\/\\]+/g, "_")
    .replace(/\s+/g, "_");

function requireBearer(authHeader) {
  if (!authHeader?.startsWith("Bearer ")) {
    throw new Error("Auth header must be in format: 'Bearer <token>'");
  }
}

function extractMediaId(res) {
  if (!res) return null;
  return res.id || res.media_id || res.mediaId || null;
}

function getFormLength(form) {
  return new Promise((resolve, reject) => {
    form.getLength((err, len) => (err ? reject(err) : resolve(len)));
  });
}

/**
 * @param {string} fileUrl            - Remote file URL to download (PDF)
 * @param {string} filename           - Desired filename (sanitized)
 * @param {string} authHeader         - "Bearer <token>"
 * @param {object} [opts]
 * @param {boolean} [opts.optimize=true]         - Run Ghostscript optimization
 * @param {boolean} [opts.saveTestCopies=true]   - Save originals/optimized in tmp for Postman tests
 * @param {boolean} [opts.useCurl=process.env.USE_CURL==='true'] - Force cURL path
 * @param {boolean} [opts.fallbackToCurl=true]   - Try cURL if axios fails
 * @param {number}  [opts.timeoutMs=60000]       - Axios request timeout
 */
const uploadMediaToTaqnyat = async (
  fileUrl,
  filename,
  authHeader,
  opts = {}
) => {
  const {
    optimize = true,
    saveTestCopies = true,
    useCurl = process.env.USE_CURL === "true",
    fallbackToCurl = true,
    timeoutMs = 60_000,
  } = opts;

  let tempPath;
  let optimizedPath;
  let finalPath;

  try {
    requireBearer(authHeader);

    const safeName = sanitizeFilename(filename || "document.pdf");

    // 1) Download to temp
    const { data: fileBinary } = await getRemoteFilePathData(fileUrl);
    if (!fileBinary) throw new Error(`Failed to download file from ${fileUrl}`);

    tempPath = join(tmpdir(), safeName);
    await writeFile(tempPath, fileBinary);

    // 2) Optional: optimize with Ghostscript
    finalPath = tempPath;
    let useOptimized = false;
    if (optimize) {
      try {
        optimizedPath = tempPath.replace(/\.pdf$/i, "_optimized.pdf");
        await optimizePdfWithGhostscript(tempPath, optimizedPath);
        finalPath = optimizedPath;
        useOptimized = true;
        console.log(`✅ PDF optimized: ${safeName}`);
      } catch (e) {
        console.warn(
          `⚠️ Optimization failed for ${safeName}, using original: ${e.message}`
        );
      }
    }

    const { size } = await stat(finalPath);
    console.log(
      `Uploading ${
        useOptimized ? "optimized" : "original"
      } file (${size} bytes) from: ${finalPath}`
    );

    // 3) Primary path: axios + form-data (with fixed Content-Length)
    if (!useCurl) {
      try {
        const form = new FormData();
        form.append("file", createReadStream(finalPath), {
          filename: safeName,
          contentType: "application/pdf",
        });

        // 👉 Key line: compute exact multipart length so the server doesn't see chunked encoding
        const contentLength = await getFormLength(form);

        const res = await axios.post(
          COMPANY_API_URLS.TAQNYAT_WHATSAPP_MEDIA,
          form,
          {
            headers: {
              ...form.getHeaders(),
              "Content-Length": contentLength,
              Authorization: authHeader,
              Accept: "application/json, */*",
              "User-Agent": "curl/8.6.0", // mimic curl if WAF is picky
            },
            maxBodyLength: Infinity,
            timeout: timeoutMs,
            validateStatus: () => true, // handle errors ourselves
            proxy: false, // avoid env proxy differences vs curl
            httpAgent,
            httpsAgent,
          }
        );

        console.log("Axios response status:", res.status);
        if (res.status >= 400) {
          throw new Error(
            `Taqnyat API error ${res.status}: ${JSON.stringify(res.data ?? "")}`
          );
        }

        const mediaId = extractMediaId(res.data);
        if (!mediaId) {
          throw new Error(
            `No media ID in response: ${JSON.stringify(res.data)}`
          );
        }

        // 4) (Optional) save test copies for Postman
        if (saveTestCopies) {
          const testDir = join(tmpdir(), "taqnyat_test_files");
          await mkdir(testDir, { recursive: true });
          const originalTestPath = join(testDir, `original_${safeName}`);
          await writeFile(originalTestPath, fileBinary);

          const optimizedBuf = await readFile(finalPath);
          const optimizedTestPath = join(testDir, `optimized_${safeName}`);
          await writeFile(optimizedTestPath, optimizedBuf);

          console.log(
            `📁 Test files saved:\n- ${originalTestPath}\n- ${optimizedTestPath}`
          );
        }

        return { mediaId, filename: safeName };
      } catch (axiosErr) {
        console.warn("Axios upload failed:", axiosErr.message);
        if (!fallbackToCurl) throw axiosErr;
        console.warn("Falling back to cURL…");
      }
    }

    // 4) Fallback: cURL (parity with your proven workflow)
    {
      const { exec } = await import("child_process");
      const { promisify } = await import("util");
      const execAsync = promisify(exec);

      // Use -L to follow redirects. Use forward slashes for safety in curl on Windows.
      const curlCmd = [
        `curl -L -X POST "${COMPANY_API_URLS.TAQNYAT_WHATSAPP_MEDIA}"`,
        `-H "Accept: */*"`,
        `-H "Authorization: ${authHeader}"`,
        `-F "file=@${finalPath.replace(
          /\\/g,
          "/"
        )};type=application/pdf;filename=${safeName}"`,
      ].join(" ");

      console.log("Executing cURL:");
      console.log(curlCmd);
      const out = await execAsync(curlCmd);
      const stdout = (out.stdout || "").trim();
      if (!stdout) throw new Error("Empty response from cURL upload.");

      let json;
      try {
        json = JSON.parse(stdout);
      } catch {
        // If HTML or text was returned, show a snippet
        const snippet = stdout.slice(0, 300).replace(/\s+/g, " ");
        throw new Error(`Non-JSON response from API: ${snippet}…`);
      }

      const mediaId = extractMediaId(json);
      if (!mediaId) {
        throw new Error(`No media ID in response: ${JSON.stringify(json)}`);
      }

      if (saveTestCopies) {
        const testDir = join(tmpdir(), "taqnyat_test_files");
        await mkdir(testDir, { recursive: true });
        const originalTestPath = join(testDir, `original_${safeName}`);
        await writeFile(originalTestPath, fileBinary);
        const optimizedBuf = await readFile(finalPath);
        const optimizedTestPath = join(testDir, `optimized_${safeName}`);
        await writeFile(optimizedTestPath, optimizedBuf);
        console.log(
          `📁 Test files saved:\n- ${originalTestPath}\n- ${optimizedTestPath}`
        );
      }

      return { mediaId, filename: safeName };
    }
  } catch (error) {
    console.warn("uploadMediaToTaqnyat failed:", error?.message);
    if (error?.response) {
      console.warn("Error status:", error.response.status);
      console.warn("Error data:", error.response.data);
      console.warn("Error headers:", error.response.headers);
    }
    throw error;
  } finally {
    // Cleanup temp files (best-effort)
    const toDelete = new Set();
    if (tempPath) toDelete.add(tempPath);
    if (optimizedPath && optimizedPath !== tempPath)
      toDelete.add(optimizedPath);

    for (const p of toDelete) {
      try {
        await unlink(p);
      } catch {
        // ignore
      }
    }
  }
};

export default uploadMediaToTaqnyat;
