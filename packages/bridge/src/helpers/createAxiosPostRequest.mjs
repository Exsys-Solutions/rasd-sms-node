/*
 *
 * Helper: `createAxiosPostRequest`.
 *
 */
import axios from "axios";

const createAxiosPostRequest = async ({ apiUrl, bodyData, requestOptions }) => {
  let response;
  let responseStatus;

  try {
    const { data, status } = await axios.post(apiUrl, bodyData, requestOptions);
    response = data;
    responseStatus = status;
  } catch (apiFetchError) {
    const { response: serverResponse, message, code } = apiFetchError || {};
    const {
      data: responseData,
      status,
      headers,
      statusText,
    } = serverResponse || {};
    responseStatus = status;
    response = responseData;

    // console.error("createAxiosPostRequest error", {
    //   apiUrl,
    //   message,
    //   code,
    //   status,
    //   statusText,
    //   headers,
    //   responseData,
    // });
  }

  return {
    response,
    responseStatus,
  };
};

export default createAxiosPostRequest;
