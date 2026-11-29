import path from "node:path";

export const CLASS_RESOURCE_MAX_BYTES = 100 * 1024 * 1024;
export const CLASS_RESOURCE_KEY_PATTERN = /^[a-f0-9]{48}\.(pdf|doc|docx|odt|txt|csv|xls|xlsx|ppt|pptx|png|jpg|jpeg|webp|mp4|webm)$/;

const resourceTypes = {
  ".pdf": "pdf",
  ".doc": "document",
  ".docx": "document",
  ".odt": "document",
  ".txt": "document",
  ".csv": "spreadsheet",
  ".xls": "spreadsheet",
  ".xlsx": "spreadsheet",
  ".ppt": "document",
  ".pptx": "document",
  ".png": "image",
  ".jpg": "image",
  ".jpeg": "image",
  ".webp": "image",
  ".mp4": "video",
  ".webm": "video",
};

const contentTypes = {
  ".pdf": ["application/pdf"],
  ".doc": ["application/msword"],
  ".docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ".odt": ["application/vnd.oasis.opendocument.text"],
  ".txt": ["text/plain"],
  ".csv": ["text/csv", "text/plain", "application/vnd.ms-excel"],
  ".xls": ["application/vnd.ms-excel"],
  ".xlsx": ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ".ppt": ["application/vnd.ms-powerpoint"],
  ".pptx": ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  ".png": ["image/png"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".webp": ["image/webp"],
  ".mp4": ["video/mp4"],
  ".webm": ["video/webm"],
};

function isValidText(buffer) {
  return !buffer.includes(0) && Buffer.from(buffer.toString("utf8"), "utf8").equals(buffer);
}

function hasExpectedSignature(extension, buffer) {
  if (extension === ".pdf") return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  if ([".doc", ".ppt", ".xls"].includes(extension)) {
    return buffer.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  }
  if ([".docx", ".odt", ".xlsx", ".pptx"].includes(extension)) {
    return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  }
  if (extension === ".txt" || extension === ".csv") return isValidText(buffer);
  if (extension === ".png") return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if ([".jpg", ".jpeg"].includes(extension)) return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (extension === ".webp") return buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  if (extension === ".mp4") return buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp";
  if (extension === ".webm") return buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  return false;
}

export function inspectClassResourceFile(fileName, contentType, buffer) {
  if (
    typeof fileName !== "string"
    || path.basename(fileName) !== fileName
    || !/^[a-zA-Z0-9][a-zA-Z0-9._ -]{0,119}$/.test(fileName)
    || !Buffer.isBuffer(buffer)
    || buffer.length === 0
    || buffer.length > CLASS_RESOURCE_MAX_BYTES
  ) {
    return null;
  }

  const extension = path.extname(fileName).toLowerCase();
  const normalizedContentType = contentType.split(";")[0].trim().toLowerCase();
  if (
    !resourceTypes[extension]
    || (normalizedContentType !== "application/octet-stream" && !contentTypes[extension].includes(normalizedContentType))
    || !hasExpectedSignature(extension, buffer)
  ) {
    return null;
  }

  return { extension, fileType: resourceTypes[extension] };
}
