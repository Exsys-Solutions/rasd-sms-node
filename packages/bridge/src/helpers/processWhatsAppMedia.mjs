/*
 *
 * Helper: `processWhatsAppMedia`.
 *
 */
import uploadMediaToTaqnyat from "./uploadMediaToTaqnyat.mjs";

const processWhatsAppMedia = async (bodyData, requestOptions, provider) => {
  try {
    const components = bodyData?.components || [];
    const header = components.find(
      (c) => c && String(c.type || "").toLowerCase() === "header"
    );
    const params = header?.parameters || [];
    const docParam = params.find(
      (p) =>
        p &&
        String(p.type || "").toLowerCase() === "document" &&
        p.document &&
        p.document.link
    );

    if (!docParam) return;

    const { link, filename } = docParam.document;

    // Extract authorization header from request options
    const authHeader =
      requestOptions?.headers?.Authorization ||
      requestOptions?.headers?.authorization;

    if (!authHeader) {
      console.warn("No authorization header found for media upload");
      return;
    }

    let mediaResult;

    // Handle different providers
    switch (provider) {
      case "TAQNYAT_WHATSAPP":
        mediaResult = await uploadMediaToTaqnyat(link, filename, authHeader);
        break;
      // Add other providers here as needed
      default:
        console.warn(`Unsupported media provider: ${provider}`);
        return;
    }

    if (mediaResult) {
      // Replace link with media ID
      delete docParam.document.link;
      docParam.document.id = mediaResult.mediaId;
      docParam.document.filename = mediaResult.filename;

      console.log(
        `Media uploaded to ${provider} with ID: ${mediaResult.mediaId}`
      );
    }
  } catch (error) {
    console.warn(
      `processWhatsAppMedia failed for ${provider}:`,
      error?.message
    );
  }
};

export default processWhatsAppMedia;
