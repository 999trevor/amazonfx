import path from "node:path";

export const BOT_DEMO_VIDEO_MAX_BYTES = 100 * 1024 * 1024;
export const BOT_DEMO_VIDEO_KEY_PATTERN = /^[a-f0-9]{48}\.(mp4|webm)$/;

export function getBotDemoVideoExtension(fileName, buffer) {
  if (
    typeof fileName !== "string"
    || path.basename(fileName) !== fileName
    || !/^[a-zA-Z0-9][a-zA-Z0-9._ -]{0,119}\.(mp4|webm)$/i.test(fileName)
    || !Buffer.isBuffer(buffer)
    || buffer.length === 0
    || buffer.length > BOT_DEMO_VIDEO_MAX_BYTES
  ) {
    return null;
  }

  const extension = path.extname(fileName).toLowerCase();
  const isMp4 = extension === ".mp4"
    && buffer.length >= 12
    && buffer.toString("ascii", 4, 8) === "ftyp";
  const isWebm = extension === ".webm"
    && buffer.length >= 4
    && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));

  return isMp4 || isWebm ? extension : null;
}
