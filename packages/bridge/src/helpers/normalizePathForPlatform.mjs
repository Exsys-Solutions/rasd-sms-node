import { platform } from "os";

const normalizePathForPlatform = (filePath) => {
  return platform() === "win32" ? filePath.replace(/\\/g, "/") : filePath;
};

export default normalizePathForPlatform;
