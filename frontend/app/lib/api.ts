export const API_URL =
  import.meta.env.VITE_API_URL ??
  (import.meta.env.DEV
    ? ""
    : typeof window !== "undefined"
      ? window.location.origin
      : "");
