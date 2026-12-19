import { API_URL } from "./api";
import { getAuthHeaders } from "./auth-utils";

export async function downloadBotPackage(slug: string, fileName: string) {
  const response = await fetch(`${API_URL}/api/bots/${encodeURIComponent(slug)}/download`, {
    credentials: "include",
    headers: getAuthHeaders(),
  });
  if (!response.ok) {
    const result = await response.json() as { error?: string };
    throw new Error(result.error ?? "Could not download the bot package.");
  }

  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}
