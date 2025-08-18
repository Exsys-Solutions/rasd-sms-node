/*
 *
 * Helper: `optimizePdfWithGhostscript`.
 *
 */
import { spawn } from "child_process";
import { platform } from "os";

const getGhostscriptCommand = () => {
  const osPlatform = platform();

  switch (osPlatform) {
    case "win32":
      return ["gswin64c", "gswin32c", "gs"];
    case "darwin":
      return ["gs"];
    case "linux":
      return ["gs"];
    default:
      return ["gs", "gswin64c", "gswin32c"];
  }
};

const normalizePathForPlatform = (filePath) => {
  return platform() === "win32" ? filePath.replace(/\\/g, "/") : filePath;
};

const optimizePdfWithGhostscript = async (inputPath, outputPath) => {
  return new Promise((resolve, reject) => {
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

      gs.on("error", () => {
        currentCommandIndex++;
        tryNextCommand();
      });
    };

    tryNextCommand();
  });
};

export default optimizePdfWithGhostscript;
