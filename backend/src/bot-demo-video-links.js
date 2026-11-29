const youtubeHosts = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtu.be"]);
const vimeoHosts = new Set(["vimeo.com", "www.vimeo.com"]);

export function getBotDemoVideoEmbedUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;

    if (youtubeHosts.has(url.hostname)) {
      let videoId = null;
      if (url.hostname.endsWith("youtu.be")) {
        videoId = url.pathname.slice(1).split("/")[0];
      } else if (url.pathname === "/watch") {
        videoId = url.searchParams.get("v");
      } else {
        videoId = url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})\/?$/)?.[1] ?? null;
      }
      return videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)
        ? `https://www.youtube-nocookie.com/embed/${videoId}`
        : null;
    }

    if (vimeoHosts.has(url.hostname)) {
      const videoId = url.pathname.match(/^\/(\d+)\/?$/)?.[1];
      return videoId ? `https://player.vimeo.com/video/${videoId}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function isBotDemoVideoUrl(value) {
  return typeof value === "string" && value.length <= 1000 && Boolean(getBotDemoVideoEmbedUrl(value));
}
