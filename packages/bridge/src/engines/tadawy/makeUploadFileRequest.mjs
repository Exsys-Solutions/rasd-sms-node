/*
 *
 * Helper: `makeUploadFileRequest`.
 *
 */
import { createReadStream } from "fs";
import { unlink } from "fs/promises";
import FormData from "form-data";
import createAxiosPostRequest from "../../helpers/createAxiosPostRequest.mjs";
import downloadFileAndOptimize from "../../helpers/downloadFileAndOptimize.mjs";

const makeUploadFileRequest = async ({
  fileUrl,
  filename,
  authorizationKey,
  authorizationValue,
  appendFileType,
  uploadUrl,
  messagingProduct,
  useContentLength,
}) => {
  const { finalFileName, finalPath, fileType } = await downloadFileAndOptimize(
    fileUrl,
    filename,
  );

  if (finalPath) {
    const formData = new FormData();
    formData.append("file", createReadStream(finalPath));
    formData.append("messaging_product", messagingProduct);

    if (appendFileType && fileType) {
      formData.append("type", fileType);
    }

    const contentLength = useContentLength
      ? await new Promise((resolve, reject) => {
          formData.getLength((lengthError, length) => {
            if (lengthError) {
              reject(lengthError);
            } else {
              resolve(length);
            }
          });
        })
      : undefined;

    const { response } = await createAxiosPostRequest({
      apiUrl: uploadUrl,
      bodyData: formData,
      requestOptions: {
        headers: {
          ...formData.getHeaders(),
          ...(useContentLength ? { "Content-Length": contentLength } : null),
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
