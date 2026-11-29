export const API_URL =
  import.meta.env.VITE_API_URL ??
  (typeof window !== "undefined" && window.location.protocol === "https:"
    ? window.location.origin
    : import.meta.env.DEV
      ? ""
      : "http://localhost:4000");
