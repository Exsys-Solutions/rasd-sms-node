/*
 *
 * Helper: `makeUploadFileRequest`.
 *
 */
import { createReadStream } from "fs";
import { writeFile, unlink } from "fs/promises";
import { join } from "path";
import { spawn } from "child_process";
import { platform } from "os";
import FormData from "form-data";
import { createRootFolderInResults } from "@exsys-server/helpers";
import { COMPANY_API_URLS } from "../../constants.mjs";
import createAxiosPostRequest from "../../helpers/createAxiosPostRequest.mjs";
import getRemoteFilePathData from "../../helpers/getRemoteFilePathData.mjs";

const createDownloadedFileInResultFolder = async (fileName, fileData) => {
  const finalResultsFolderPath = await createRootFolderInResults(
    "downloadedFiles"
  );

  const writtenFilePath = join(finalResultsFolderPath, fileName);

  await writeFile(writtenFilePath, fileData);

  return writtenFilePath;
};

// Platform-aware Ghostscript command detection
const getGhostscriptCommand = () => {
  const osPlatform = platform();

  switch (osPlatform) {
    case "win32":
      // Try Windows commands in order of preference
      return ["gswin64c", "gswin32c", "gs"];
    case "darwin":
      // macOS
      return ["gs"];
    case "linux":
      // Linux
      return ["gs"];
    default:
      // Fallback for other platforms
      return ["gs", "gswin64c", "gswin32c"];
  }
};

// Platform-aware path normalization
const normalizePathForPlatform = (filePath) => {
  const osPlatform = platform();

  if (osPlatform === "win32") {
    // Windows: Convert backslashes to forward slashes for Ghostscript
    return filePath.replace(/\\/g, "/");
  } else {
    // Unix-like systems: Keep forward slashes
    return filePath;
  }
};

// Simple Ghostscript PDF optimization
const optimizePdfWithGhostscript = async (inputPath, outputPath) => {
  return new Promise((resolve, reject) => {
    // Get platform-specific commands
    const gsCommands = getGhostscriptCommand();
    let currentCommandIndex = 0;

    const tryNextCommand = () => {
      if (currentCommandIndex >= gsCommands.length) {
        reject(
          new Error(
            `Ghostscript not found. Please install Ghostscript on your ${platform()} system.`
          )
        );
        return;
      }

      const gsCommand = gsCommands[currentCommandIndex];

      // Normalize paths for the current platform
      const normalizedInputPath = normalizePathForPlatform(inputPath);
      const normalizedOutputPath = normalizePathForPlatform(outputPath);

      const args = [
        "-sDEVICE=pdfwrite",
        "-dCompatibilityLevel=1.4",
        "-dPDFSETTINGS=/printer",
        "-dNOPAUSE",
        "-dQUIET",
        "-dBATCH",
        "-dEmbedAllFonts=true",
        "-dSubsetFonts=true",
        `-sOutputFile=${normalizedOutputPath}`,
        normalizedInputPath,
      ];

      const gs = spawn(gsCommand, args);

      gs.on("close", (code) => {
        if (code === 0) {
          console.log(
            `Ghostscript optimization successful using: ${gsCommand} (${platform()})`
          );
          resolve(outputPath);
        } else {
          currentCommandIndex++;
          tryNextCommand();
        }
      });

      gs.on("error", (error) => {
        currentCommandIndex++;
        tryNextCommand();
      });
    };

    tryNextCommand();
  });
};

const { TADAWY_MEDIA } = COMPANY_API_URLS;

const makeUploadFileRequest = async (
  fileUrl,
  filename,
  { authorizationKey, authorizationValue }
) => {
  const { data: fileBinary } = await getRemoteFilePathData(fileUrl);

  if (fileBinary) {
    const writtenFilePath = await createDownloadedFileInResultFolder(
      filename,
      fileBinary
    );

    let uploadFilePath = writtenFilePath;

    // Try to optimize PDF with Ghostscript
    try {
      const optimizedFilePath = writtenFilePath.replace(
        ".pdf",
        "_optimized.pdf"
      );

      // Use platform-aware path normalization
      await optimizePdfWithGhostscript(writtenFilePath, optimizedFilePath);
      uploadFilePath = optimizedFilePath;
      console.log(`PDF optimized successfully: ${filename}`);
    } catch (error) {
      console.warn(
        `PDF optimization failed for ${filename}, using original:`,
        error.message
      );
      // Continue with original file
    }

    const formData = new FormData();
    formData.append("messaging_product", "WHATSAPP");
    formData.append("file", createReadStream(uploadFilePath));

    const { response } = await createAxiosPostRequest({
      apiUrl: TADAWY_MEDIA,
      bodyData: formData,
      requestOptions: {
        headers: {
          ...formData.getHeaders(),
          [authorizationKey]: authorizationValue,
        },
      },
    });

    // Clean up files
    try {
      await unlink(writtenFilePath);
      if (uploadFilePath !== writtenFilePath) {
        await unlink(uploadFilePath);
      }
    } catch (cleanupError) {
      console.warn("File cleanup failed:", cleanupError.message);
    }

    const { id } = response || {};

    return { id, filename };
  }

  return false;
};

export default makeUploadFileRequest;

// const s = await makeUploadFileRequest(
//   "http://149.102.140.8:7778/reports/rwservlet?server=rep_server_FRHome1+report=D:\\ExsysReports\\LBRESULTALL.rep+userid=EXSYS_API/EXSYS_API@tadawi2020.dyndns.biz:1521/EXSYS+desformat=pdf+DESTYPE=cache+P_ORGANIZATION_NO=03+P_PATIENT_RESULT_NO=23/038817",
//   "ahmed.pdf",
//   {
//     authorizationKey: "D360-API-KEY",
//     authorizationValue: "tvDPD4ITNenVzIRzBWongnK7AK",
//   }
// );

// console.log("s", s);
