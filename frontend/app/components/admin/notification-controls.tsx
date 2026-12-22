import { useCallback, useEffect, useState, type FormEvent } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

type Announcement = {
  title: string;
  message: string;
  sent_at: string;
  recipient_count: number | string;
  sender_name: string | null;
};

type Overview = {
  active_members: number;
  announcements: Announcement[];
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const result = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(result.error ?? `Request failed (${response.status}).`);
  return result;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function NotificationControls() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setOverview(await request<Overview>("/api/admin/notifications/overview"));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load notification overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function sendAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm(`Send this in-app announcement to members who have announcements enabled?`)) return;
    setSending(true);
    setError("");
    setNotice("");
    try {
      const result = await request<{ recipients: number }>("/api/admin/notifications/announcements", {
        method: "POST",
        body: JSON.stringify({ title, message }),
      });
      setTitle("");
      setMessage("");
      setNotice(`Announcement sent to ${result.recipients} member${result.recipients === 1 ? "" : "s"}.`);
      await loadOverview();
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Could not send this announcement.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="notification-admin">
      <header className="bots-admin-heading">
        <div>
          <span className="eyebrow dark-eyebrow">MEMBER COMMUNICATIONS</span>
          <h1>Notifications</h1>
          <p>Send in-app announcements and see recent delivery totals.</p>
        </div>
      </header>

      <div className="bots-admin-notice">
        Announcements appear in members’ notification centers. Only active member accounts with announcements enabled receive them. Email delivery is not configured.
      </div>
      {error && <div className="admin-data-error" role="alert">{error}</div>}
      {notice && <p className="admin-message success" role="status">{notice}</p>}

      <div className="notification-admin-audience">
        <span>ACTIVE MEMBER AUDIENCE</span>
        <strong>{loading && !overview ? "—" : overview?.active_members ?? 0}</strong>
        <small>Actual delivery excludes members who opted out of announcements.</small>
      </div>

      <form className="notification-compose" onSubmit={(event) => void sendAnnouncement(event)}>
        <h2>Send an announcement</h2>
        <p>Use this for important platform updates, schedule changes, or member-wide information.</p>
        <label>Title<input value={title} onChange={(event) => setTitle(event.target.value)} minLength={4} maxLength={160} required /></label>
        <label>Message<textarea value={message} onChange={(event) => setMessage(event.target.value)} minLength={10} maxLength={5000} rows={5} required /></label>
        <button className="primary-button" type="submit" disabled={sending}>{sending ? "Sending…" : "Send to members"}</button>
      </form>

      <section className="notification-history">
        <div className="notification-history-heading">
          <div><h2>Recent announcements</h2><p>Latest 20 announcement sends.</p></div>
          <button className="sign-in-button" type="button" onClick={() => void loadOverview()} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button>
        </div>
        {overview?.announcements.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table notification-history-table">
              <thead><tr><th>ANNOUNCEMENT</th><th>SENT BY</th><th>RECIPIENTS</th><th>SENT</th></tr></thead>
              <tbody>{overview.announcements.map((announcement, index) => (
                <tr key={`${announcement.sent_at}-${index}`}>
                  <td><strong>{announcement.title}</strong><small>{announcement.message}</small></td>
                  <td>{announcement.sender_name ?? "Administrator"}</td>
                  <td>{Number(announcement.recipient_count)}</td>
                  <td>{formatDate(announcement.sent_at)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="admin-empty">{loading ? "Loading announcements…" : "No announcements have been sent yet."}</p>}
      </section>
    </section>
  );
}
