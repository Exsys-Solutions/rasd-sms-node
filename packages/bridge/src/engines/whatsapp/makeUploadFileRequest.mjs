/*
 * TAQNYAT WhatsApp File Upload Module
 *
 * This module handles file uploads for TAQNYAT WhatsApp with PDF optimization
 */

import { createReadStream } from "fs";
import { writeFile, unlink } from "fs/promises";
import { join } from "path";
import FormData from "form-data";
import { createRootFolderInResults } from "@exsys-server/helpers";
import { COMPANY_API_URLS } from "../../constants.mjs";
import createAxiosPostRequest from "../../helpers/createAxiosPostRequest.mjs";
import getRemoteFilePathData from "../../helpers/getRemoteFilePathData.mjs";
import { optimizePdf, isPdfFile } from "../../helpers/pdfOptimization.mjs";

const createDownloadedFileInResultFolder = async (fileName, fileData) => {
  const finalResultsFolderPath = await createRootFolderInResults(
    "downloadedFiles"
  );

  const writtenFilePath = join(finalResultsFolderPath, fileName);

  await writeFile(writtenFilePath, fileData);

  return writtenFilePath;
};

const { TAQNYAT_WHATSAPP_MEDIA } = COMPANY_API_URLS;

const makeUploadFileRequest = async (
  fileUrl,
  filename,
  { authorizationKey, authorizationValue }
) => {
  console.log(`📤 Starting TAQNYAT file upload: ${filename}`);

  const { data: fileBinary } = await getRemoteFilePathData(fileUrl);

  if (fileBinary) {
    const writtenFilePath = await createDownloadedFileInResultFolder(
      filename,
      fileBinary
    );

    let uploadFilePath = writtenFilePath;

    // Try to optimize PDF with Ghostscript
    if (isPdfFile(filename)) {
      try {
        const optimizedFilePath = writtenFilePath.replace(
          ".pdf",
          "_optimized.pdf"
        );

        console.log(`🔧 Attempting PDF optimization for: ${filename}`);
        const optimizationSuccess = await optimizePdf(
          writtenFilePath,
          optimizedFilePath
        );

        if (optimizationSuccess) {
          uploadFilePath = optimizedFilePath;
          console.log(`✅ PDF optimized successfully: ${filename}`);
        } else {
          console.log(
            `⚠️  PDF optimization failed for ${filename}, using original`
          );
        }
      } catch (error) {
        console.warn(
          `❌ PDF optimization failed for ${filename}, using original:`,
          error.message
        );
        // Continue with original file
      }
    } else {
      console.log(`📄 File is not PDF, skipping optimization: ${filename}`);
    }

    // Upload to TAQNYAT media endpoint
    try {
      const formData = new FormData();
      formData.append("file", createReadStream(uploadFilePath));

      console.log(`📤 Uploading to TAQNYAT media endpoint: ${filename}`);

      const { response } = await createAxiosPostRequest({
        apiUrl: TAQNYAT_WHATSAPP_MEDIA,
        bodyData: formData,
        requestOptions: {
          headers: {
            ...formData.getHeaders(),
            [authorizationKey]: authorizationValue,
          },
        },
      });

      console.log(`✅ TAQNYAT upload successful: ${filename}`);
      console.log(`📄 TAQNYAT response:`, JSON.stringify(response, null, 2));

      // Clean up files
      try {
        await unlink(writtenFilePath);
        if (uploadFilePath !== writtenFilePath) {
          await unlink(uploadFilePath);
        }
        console.log(`🧹 Cleaned up temporary files for: ${filename}`);
      } catch (cleanupError) {
        console.warn("File cleanup failed:", cleanupError.message);
      }

      const { id } = response || {};

      return { id, filename };
    } catch (uploadError) {
      console.error(
        `❌ TAQNYAT upload failed for ${filename}:`,
        uploadError.message
      );

      // Clean up files on error
      try {
        await unlink(writtenFilePath);
        if (uploadFilePath !== writtenFilePath) {
          await unlink(uploadFilePath);
        }
      } catch (cleanupError) {
        console.warn("File cleanup failed:", cleanupError.message);
      }

      return false;
    }
  }

  console.log(`❌ No file binary data for: ${filename}`);
  return false;
};

export default makeUploadFileRequest;
