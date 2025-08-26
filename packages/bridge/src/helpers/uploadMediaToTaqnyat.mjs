/*
 *
 * Helper: `uploadMediaToTaqnyat`.
 *
 */
import { writeFile, unlink } from "fs/promises";
import { join } from "path";
import { createReadStream } from "fs";
import { tmpdir } from "os";
import axios from "axios";
import FormData from "form-data";
import getRemoteFilePathData from "./getRemoteFilePathData.mjs";
import optimizePdfWithGhostscript from "./optimizePdfWithGhostscript.mjs";
import { TAQNYAT_WHATSAPP_MEDIA } from "../constants.mjs";

const sanitizeFilename = (name) =>
  String(name || "file.pdf")
    .replace(/[\/\\]+/g, "_")
    .replace(/[\s]+/g, "_");

const uploadMediaToTaqnyat = async (fileUrl, filename, authHeader) => {
  try {
    const safeName = sanitizeFilename(filename || "document.pdf");

    // Download the file
    const { data: fileBinary } = await getRemoteFilePathData(fileUrl);
    if (!fileBinary) {
      throw new Error(`Failed to download file from ${fileUrl}`);
    }

    // Create temporary file path
    const tempPath = join(tmpdir(), safeName);

    // Write to temporary location
    await writeFile(tempPath, fileBinary);

    let finalPath = tempPath;
    try {
      const optimizedPath = tempPath.replace(/\.pdf$/i, "_optimized.pdf");
      await optimizePdfWithGhostscript(tempPath, optimizedPath);
      finalPath = optimizedPath;
      console.log(`File optimized successfully: ${safeName}`);
    } catch (err) {
      console.warn(
        `File optimization failed for ${safeName}, using original: ${err.message}`
      );
    }

    // Upload to Taqnyat media API
    const formData = new FormData();
    formData.append("file", createReadStream(finalPath));

    const uploadResponse = await axios.post(TAQNYAT_WHATSAPP_MEDIA, formData, {
      headers: {
        ...formData.getHeaders(),
        Authorization: authHeader,
      },
    });

    const mediaId = uploadResponse.data?.id;
    if (!mediaId) {
      throw new Error("No media ID received from Taqnyat upload API");
    }

    // Clean up temporary files
    try {
      await unlink(tempPath);
      if (finalPath !== tempPath) {
        await unlink(finalPath);
      }
    } catch (cleanupError) {
      console.warn("Failed to cleanup temporary files:", cleanupError.message);
    }

    return {
      mediaId,
      filename: safeName,
    };
  } catch (error) {
    console.warn("uploadMediaToTaqnyat failed:", error?.message);
    throw error;
  }
};

export default uploadMediaToTaqnyat;
