/*
 * Shared PDF Optimization Module
 *
 * This module provides cross-platform PDF optimization functionality
 * that can be used by multiple engines (TADAWY, TAQNYAT_WHATSAPP, etc.)
 */

import { spawn } from "child_process";
import { platform } from "os";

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

// Main PDF optimization function
const optimizePdf = async (inputPath, outputPath) => {
  try {
    await optimizePdfWithGhostscript(inputPath, outputPath);
    console.log(`PDF optimized successfully: ${inputPath} -> ${outputPath}`);
    return true;
  } catch (error) {
    console.warn(`PDF optimization failed: ${error.message}`);
    return false;
  }
};

// Check if file is a PDF
const isPdfFile = (filePath) => {
  return filePath.toLowerCase().endsWith(".pdf");
};

export {
  optimizePdf,
  optimizePdfWithGhostscript,
  getGhostscriptCommand,
  normalizePathForPlatform,
  isPdfFile,
};
