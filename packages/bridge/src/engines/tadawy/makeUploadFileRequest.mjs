/*
 *
 * Helper: `makeUploadFileRequest`.
 *
 */
import { createReadStream } from "fs";
import { unlink } from "fs/promises";
import FormData from "form-data";
import { COMPANY_API_URLS } from "../../constants.mjs";
import createAxiosPostRequest from "../../helpers/createAxiosPostRequest.mjs";
import downloadFileAndOptimize from "../../helpers/downloadFileAndOptimize.mjs";

const { TADAWY_MEDIA } = COMPANY_API_URLS;

const makeUploadFileRequest = async (
  fileUrl,
  filename,
  { authorizationKey, authorizationValue },
) => {
  const { finalFileName, finalPath } = await downloadFileAndOptimize(
    fileUrl,
    filename,
  );

  if (finalPath) {
    const formData = new FormData();
    formData.append("messaging_product", "WHATSAPP");
    formData.append("file", createReadStream(finalPath));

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
      await unlink(finalPath);
    } catch (cleanupError) {
      console.warn("File cleanup failed:", cleanupError.message);
    }

    const { id } = response || {};

    return { id, filename: finalFileName };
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
