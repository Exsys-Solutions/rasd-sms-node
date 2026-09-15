/*
 *
 * Helper: `createWhatsAppRequestAndUpdateExsysServer`.
 *
 */
import { camelCaseFirstLetter } from "@exsys-server/helpers";
import { COMPANY_API_URLS, CERTIFICATE_NAMES } from "../../constants.mjs";
import createAxiosPostRequest from "../../helpers/createAxiosPostRequest.mjs";
import postCompanyDataResponseToExsysDB from "../../helpers/postCompanyDataResponseToExsysDB.mjs";
import downloadFileAndOptimize from "../../helpers/downloadFileAndOptimize.mjs";

const { MOTTASL, TAQNYAT_WHATSAPP, JAWALY_4_WHATSAPP } = CERTIFICATE_NAMES;

const {
  MOTTASL_PRODUCTION,
  TAQNYAT_WHATSAPP_PRODUCTION,
  JAWALY_4_WHATSAPP_PRODUCTION,
} = COMPANY_API_URLS;

const variablesMap = {
  [MOTTASL]: {
    apiUrl: MOTTASL_PRODUCTION,
    createExsysDataFromResponse: (response, responseStatus) => {
      const {
        status,
        statusText,
        messageId: whatsapp_message_id,
        customerId,
      } = response;

      return {
        status: status || responseStatus,
        statusText,
        whatsapp_message_id,
        customerId,
      };
    },
  },
  [TAQNYAT_WHATSAPP]: {
    apiUrl: TAQNYAT_WHATSAPP_PRODUCTION,
    createExsysDataFromResponse: (response, responseStatus) => {
      const { statuses, message, reason } = response;

      const { message_id: whatsapp_message_id } = statuses || {};

      return {
        status: responseStatus,
        whatsapp_message_id,
        message,
        reason,
      };
    },
  },

  [JAWALY_4_WHATSAPP]: {
    apiUrl: JAWALY_4_WHATSAPP_PRODUCTION,
    createExsysDataFromResponse: (response, responseStatus) => {
      const {
        id: whatsapp_message_id,
        sent,
        message,
        number,
        description,
      } = response;

      return {
        status: responseStatus,
        statusText: !!sent ? "ok" : undefined,
        whatsapp_message_id,
        sent,
        message,
        description,
        number,
      };
    },
  },
};

const maybeOptimizeAndHostPdf = async (bodyData) => {
  try {
    const components = bodyData?.components || [];
    const header = components.find(
      (c) => c && String(c.type || "").toLowerCase() === "header",
    );
    const params = header?.parameters || [];
    const docParam = params.find(
      (p) =>
        p &&
        String(p.type || "").toLowerCase() === "document" &&
        p.document &&
        p.document.link,
    );

    if (!docParam) return;

    const { link, filename } = docParam.document;

    const { finalFileName, publicLink } = await downloadFileAndOptimize(
      link,
      filename,
    );

    docParam.document.link = publicLink;
    docParam.document.filename = finalFileName;
    console.log(`PDF hosted at: ${publicLink}`);
  } catch (e) {
    console.warn("maybeOptimizeAndHostPdf failed:", e?.message);
  }
};

const createWhatsAppRequestAndUpdateExsysServer = async ({
  bodyData,
  companySiteRequestOptions,
  exsysBaseUrl,
  messageId,
  companyName,
}) => {
  const { apiUrl, createExsysDataFromResponse } = variablesMap[companyName];

  if (companyName === TAQNYAT_WHATSAPP) {
    await maybeOptimizeAndHostPdf(bodyData);
  }

  const { response, responseStatus } = await createAxiosPostRequest({
    apiUrl,
    bodyData,
    requestOptions: companySiteRequestOptions,
  });

  const __response = response || {};

  const finalResults = createExsysDataFromResponse(__response, responseStatus);

  const apiPostDataToExsys = {
    message_id: messageId,
    ...finalResults,
  };

  const {
    isInternetDisconnectedWhenPostingDataToExsys,
    isSuccessPostingDataToExsys,
    isDataSentToExsys,
  } = await postCompanyDataResponseToExsysDB({
    apiId: "POST_WHATSAPP_RESPONSE_TO_EXSYS",
    apiPostData: apiPostDataToExsys,
    exsysBaseUrl,
  });

  const _companyName = camelCaseFirstLetter(
    companyName
      .toLowerCase()
      .replace(/\_\w/, (s) => s.toUpperCase().replace("_", "")),
  );

  return {
    shouldRestartServer: isInternetDisconnectedWhenPostingDataToExsys,
    localResultsData: {
      [`exsysDataSentTo${_companyName}Server`]: bodyData,
      [`${_companyName}Response`]: response,
      [`dataSentToExsysBased${_companyName}Response`]: apiPostDataToExsys,
      [`is${_companyName}DataSentToExsys`]: isDataSentToExsys,
      [`succeededToPost${_companyName}DataToExsysServer`]:
        isInternetDisconnectedWhenPostingDataToExsys
          ? false
          : isSuccessPostingDataToExsys,
    },
  };
};

export default createWhatsAppRequestAndUpdateExsysServer;
