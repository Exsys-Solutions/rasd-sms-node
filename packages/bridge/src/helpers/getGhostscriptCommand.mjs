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

export default getGhostscriptCommand;
