const sanitizeFilename = (name) =>
  String(name || "file.pdf")
    .replace(/[\/\\]+/g, "_")
    .replace(/[\s]+/g, "_");

export default sanitizeFilename;
