/*
 *
 * Engine: `startWhatsAppClientsApis`.
 *
 */
import { isObjectHasData, isArrayHasData } from "@exsys-server/helpers";
import { CERTIFICATE_NAMES, RESULTS_FOLDER_PATHS } from "../../constants.mjs";
import createExsysQueryRequest from "../../helpers/createExsysQueryRequest.mjs";
import createWhatsAppRequestAndUpdateExsysServer from "./createWhatsAppRequestAndUpdateExsysServer.mjs";
import updateResultsFolder from "../../helpers/updateResultsFolder.mjs";
import makeUploadFileRequest from "./makeUploadFileRequest.mjs";

const { MOTTASL } = CERTIFICATE_NAMES;

const maxRestartMs = 8000;

const startWhatsAppClientsApis = async (options) => {
  const { companyName } = options;
  const resultsFolderPath = RESULTS_FOLDER_PATHS[companyName];

  try {
    const {
      updateTimeoutRefAndRestart,
      companySiteRequestOptions,
      exsysBaseUrl,
    } = options;
    const { response, isInternetDisconnected } = await createExsysQueryRequest({
      exsysBaseUrl,
      apiId: "QUERY_EXSYS_WHATSAPP_MESSAGE_DATA",
      params: {
        companyName,
      },
    });

    if (isInternetDisconnected) {
      updateTimeoutRefAndRestart();
      return;
    }

    const {
      authorization_Key,
      authorization_Value,
      message_id,
      files,
      ...bodyData
    } = response || {};

    if (
      !isObjectHasData(response) ||
      !message_id ||
      !authorization_Value ||
      !authorization_Key
    ) {
      setTimeout(
        async () => await startWhatsAppClientsApis(options),
        maxRestartMs
      );
      return;
    }

    // Handle file uploads for TAQNYAT_WHATSAPP
    let filesUploadedResults = [];
    if (
      isArrayHasData(files) &&
      companyName === CERTIFICATE_NAMES.TAQNYAT_WHATSAPP
    ) {
      console.log(`📁 Processing ${files.length} files for TAQNYAT_WHATSAPP`);

      const headersValues = {
        authorizationKey: authorization_Key,
        authorizationValue: authorization_Value,
      };

      const configPromises = files.map(
        async ({ url, filename }) =>
          await makeUploadFileRequest(url, filename, headersValues)
      );

      filesUploadedResults = (await Promise.all(configPromises)).filter(
        Boolean
      );

      console.log(
        `✅ Successfully uploaded ${filesUploadedResults.length} files`
      );
    }

    // Prepare message data with file attachments for TAQNYAT_WHATSAPP
    let messageData = bodyData;

    if (
      isArrayHasData(filesUploadedResults) &&
      companyName === CERTIFICATE_NAMES.TAQNYAT_WHATSAPP
    ) {
      // For TAQNYAT, we need to modify the message to include document attachments
      // This assumes the bodyData contains the message structure
      messageData = {
        ...bodyData,
        // Add document attachments if files were uploaded
        documents: filesUploadedResults.map(({ id, filename }) => ({
          id,
          filename,
          caption: `Document: ${filename}`,
        })),
      };

      console.log(
        `📎 Added ${filesUploadedResults.length} document attachments to message`
      );
    }

    const { localResultsData, shouldRestartServer } =
      await createWhatsAppRequestAndUpdateExsysServer({
        bodyData: messageData,
        exsysBaseUrl,
        messageId: message_id,
        companyName,
        companySiteRequestOptions: {
          ...companySiteRequestOptions,
          headers: {
            ...companySiteRequestOptions.headers,
            [authorization_Key]: authorization_Value,
          },
        },
      });

    await updateResultsFolder({
      resultsFolderPath,
      data: localResultsData,
    });

    if (shouldRestartServer) {
      updateTimeoutRefAndRestart();
      return;
    }

    setTimeout(
      async () => await startWhatsAppClientsApis(options),
      maxRestartMs
    );
  } catch (error) {
    console.error("error", error);
    setTimeout(
      async () => await startWhatsAppClientsApis(options),
      maxRestartMs
    );
  }
};

export default startWhatsAppClientsApis;
