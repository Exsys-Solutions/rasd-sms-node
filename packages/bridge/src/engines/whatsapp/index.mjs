/*
 *
 * Engine: `startWhatsAppClientsApis`.
 *
 */
import { isArrayHasData, isObjectHasData } from "@exsys-server/helpers";
import {
  CERTIFICATE_NAMES,
  COMPANY_API_URLS,
  RESULTS_FOLDER_PATHS,
} from "../../constants.mjs";
import createExsysQueryRequest from "../../helpers/createExsysQueryRequest.mjs";
import createWhatsAppRequestAndUpdateExsysServer from "./createWhatsAppRequestAndUpdateExsysServer.mjs";
import updateResultsFolder from "../../helpers/updateResultsFolder.mjs";
import makeUploadFileRequest from "../tadawy/makeUploadFileRequest.mjs";

const { TAQNYAT_WHATSAPP } = CERTIFICATE_NAMES;

const maxRestartMs = 8000;

const startWhatsAppClientsApis = async (options) => {
  const { companyName } = options;
  const resultsFolderPath = RESULTS_FOLDER_PATHS[companyName];

  const IS_TAQNYAT_WHATSAPP = companyName === TAQNYAT_WHATSAPP;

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
        maxRestartMs,
      );
      return;
    }

    let finalBodyData = bodyData;

    // console.log(
    //   "filesUploadedResults",
    //   JSON.stringify({
    //     files,
    //     bodyData,
    //   }),
    // );

    if (IS_TAQNYAT_WHATSAPP && isArrayHasData(files)) {
      const configPromises = files.map(
        async ({ url, filename }) =>
          await makeUploadFileRequest({
            authorizationKey: authorization_Key,
            authorizationValue: authorization_Value,
            fileUrl: url,
            filename,
            appendFileType: true,
            messagingProduct: "whatsapp",
            uploadUrl: COMPANY_API_URLS.TAQNYAT_WHATSAPP_MEDIA,
            useContentLength: true,
          }),
      );

      const filesUploadedResults = (await Promise.all(configPromises)).filter(
        Boolean,
      );

      if (filesUploadedResults.length) {
        const {
          template: { components, ...restTemplate },
          ...restMessage
        } = bodyData;

        finalBodyData = {
          ...restMessage,
          template: {
            ...restTemplate,
            components: [
              ...(isArrayHasData(filesUploadedResults)
                ? [
                    {
                      type: "header",
                      parameters: filesUploadedResults.map((document) => ({
                        type: "document",
                        document,
                      })),
                    },
                  ]
                : []),
              ...components,
            ],
          },
        };
      }

      // console.log(
      //   "filesUploadedResults",
      //   JSON.stringify({
      //     // files,
      //     // bodyData,
      //     filesUploadedResults,
      //     // finalBodyData,
      //   }),
      // );
    }

    // return;

    const { localResultsData, shouldRestartServer } =
      await createWhatsAppRequestAndUpdateExsysServer({
        bodyData: finalBodyData,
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
      maxRestartMs,
    );
  } catch (error) {
    console.error("error", error);
    setTimeout(
      async () => await startWhatsAppClientsApis(options),
      maxRestartMs,
    );
  }
};

export default startWhatsAppClientsApis;
