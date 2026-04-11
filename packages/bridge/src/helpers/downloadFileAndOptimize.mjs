/*
 *
 * Helper: `downloadFileAndOptimize`.
 *
 */
import { join } from "path";
import { writeFile } from "fs/promises";
import sanitizeFilename from "./sanitizeFilename.mjs";
import getRemoteFilePathData from "./getRemoteFilePathData.mjs";
import optimizePdfWithGhostscript from "./optimizePdfWithGhostscript.mjs";

const downloadFileAndOptimize = async (link, filename) => {
  const safeName = sanitizeFilename(filename || "document.pdf");

  // Get configuration from environment variables with fallbacks
  const baseUrl = process.env.PUBLIC_BASE_URL || "http://136.243.62.235:9090";
  const staticFilesPath =
    process.env.STATIC_FILES_PATH || "D:\\apex\\images\\exsys\\whatsupFile";
  const staticFilesUrlPath =
    process.env.STATIC_FILES_URL_PATH || "i/exsys/whatsupFile";

  // Create the target directory path
  const targetPath = join(staticFilesPath, safeName);

  const { data: fileBinary } = await getRemoteFilePathData(link);
  if (!fileBinary) {
    console.warn(`Failed to download PDF from ${link}`);
    return;
  }

  // Write to the configured static files directory
  await writeFile(targetPath, fileBinary);

  let finalPath = targetPath;
  try {
    const optimizedPath = targetPath.replace(/\.pdf$/i, "_optimized.pdf");
    await optimizePdfWithGhostscript(targetPath, optimizedPath);
    finalPath = optimizedPath;
    console.log(`PDF optimized successfully: ${safeName}`);
  } catch (err) {
    console.warn(
      `PDF optimization failed for ${safeName}, using original: ${err.message}`,
    );
  }

  const finalFileName = finalPath.split("/").pop().split("\\").pop();
  const publicLink = `${baseUrl}/${staticFilesUrlPath}/${finalFileName}`;

  return {
    publicLink,
    finalFileName,
    finalPath,
  };
};

export default downloadFileAndOptimize;
