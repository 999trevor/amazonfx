import { useCallback, useEffect, useState, type FormEvent } from "react";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

type SocialPlatform = "telegram" | "tiktok" | "whatsapp";

type SocialLink = {
  platform: SocialPlatform;
  url: string;
  enabled: boolean;
};

const socialPlatforms: Array<{ id: SocialPlatform; label: string; description: string }> = [
  { id: "telegram", label: "Telegram", description: "Join our community" },
  { id: "tiktok", label: "TikTok", description: "Follow our videos" },
  { id: "whatsapp", label: "WhatsApp", description: "Chat with us" },
];

export function SocialLinksManagement() {
  const [links, setLinks] = useState<SocialLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadLinks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/social-links/manage`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const result = await response.json() as { links?: SocialLink[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? `Request failed (${response.status}).`);
      if (!Array.isArray(result.links)) throw new Error("The social links response was invalid.");
      setLinks(result.links);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load social links.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  function updateLink(platform: SocialPlatform, changes: Partial<SocialLink>) {
    setLinks((current) => current.map((link) => (
      link.platform === platform ? { ...link, ...changes } : link
    )));
  }

  async function saveLinks(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API_URL}/api/social-links/manage`, {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({ links }),
      });
      const result = await response.json() as { links?: SocialLink[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? `Request failed (${response.status}).`);
      if (!Array.isArray(result.links)) throw new Error("The saved social links response was invalid.");
      setLinks(result.links);
      setNotice("Social links saved.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save social links.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="social-links-admin">
      <header className="bots-admin-heading">
        <div>
          <span className="eyebrow dark-eyebrow">PUBLIC SITE</span>
          <h1>Social links</h1>
          <p>Manage the links shown on the public landing page.</p>
        </div>
      </header>

      {error && <div className="admin-data-error" role="alert">{error}</div>}
      {notice && <p className="admin-message success" role="status">{notice}</p>}

      {loading ? (
        <p className="admin-empty">Loading social links…</p>
      ) : (
        <form className="admin-create-form" onSubmit={(event) => void saveLinks(event)}>
          <h2>Social platforms</h2>
          <p>Links must point to the official profile domain for each platform.</p>
          <div className="admin-form-grid social-link-editor-grid">
            {socialPlatforms.map(({ id, label, description }) => {
              const link = links.find((item) => item.platform === id);
              if (!link) return null;
              return (
                <fieldset className="social-link-editor" key={id}>
                  <legend>{label}</legend>
                  <label>
                    Profile URL
                    <input
                      type="url"
                      value={link.url}
                      onChange={(event) => updateLink(id, { url: event.target.value })}
                      maxLength={1000}
                      required
                    />
                  </label>
                  <label className="social-link-enabled">
                    <input
                      type="checkbox"
                      checked={link.enabled}
                      onChange={(event) => updateLink(id, { enabled: event.target.checked })}
                    />
                    <span>Show on public page</span>
                  </label>
                  <small>{description}</small>
                </fieldset>
              );
            })}
          </div>
          <button className="primary-button" type="submit" disabled={saving || links.length !== 3}>
            {saving ? "Saving…" : "Save social links"}
          </button>
        </form>
      )}
    </section>
  );
}
