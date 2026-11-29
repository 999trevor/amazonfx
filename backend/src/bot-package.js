import path from "node:path";

export const BOT_PACKAGE_MAX_BYTES = 25 * 1024 * 1024;
export const BOT_PACKAGE_KEY_PATTERN = /^[a-f0-9]{48}\.(ex4|ex5|zip|apk)$/;

const packageFileNamePattern = /^[a-zA-Z0-9][a-zA-Z0-9._ -]{0,119}\.(ex4|ex5|zip|apk)$/i;

export function getBotPackageExtension(fileName, buffer) {
  if (
    typeof fileName !== "string"
    || path.basename(fileName) !== fileName
    || !packageFileNamePattern.test(fileName)
    || !Buffer.isBuffer(buffer)
    || buffer.length === 0
    || buffer.length > BOT_PACKAGE_MAX_BYTES
  ) {
    return null;
  }

  const extension = path.extname(fileName).toLowerCase();
  if (extension === ".apk" && !buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) {
    return null;
  }
  return extension;
}
