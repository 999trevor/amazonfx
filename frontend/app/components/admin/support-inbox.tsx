import { useCallback, useEffect, useState, type FormEvent } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

type TicketStatus = "open" | "in_progress" | "awaiting_member" | "resolved" | "closed";
type Ticket = {
  id: number;
  user_id: number;
  subject: string;
  category: string;
  status: TicketStatus;
  created_at: string;
  updated_at: string;
  member_name: string;
  member_email: string;
  latest_message?: string;
  latest_sender_role?: "member" | "admin";
};
type TicketMessage = {
  id: number;
  sender_role: "member" | "admin";
  sender_name: string;
  message: string;
  created_at: string;
};

const ticketStatuses: TicketStatus[] = ["open", "in_progress", "awaiting_member", "resolved", "closed"];
const statusLabels: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  awaiting_member: "Awaiting member",
  resolved: "Resolved",
  closed: "Closed",
};

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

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

export function SupportInbox() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [threadLoading, setThreadLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadTickets = useCallback(async (preferredId?: number | null) => {
    const result = await request<{ tickets: Ticket[] }>(`/api/admin/support/tickets?status=${statusFilter}`);
    setTickets(result.tickets);
    const nextId = preferredId ?? selectedId;
    const chosen = result.tickets.find((ticket) => ticket.id === nextId) ?? result.tickets[0] ?? null;
    setSelectedId(chosen?.id ?? null);
    return chosen;
  }, [selectedId, statusFilter]);

  const loadThread = useCallback(async (ticketId: number) => {
    setThreadLoading(true);
    try {
      const result = await request<{ ticket: Ticket; messages: TicketMessage[] }>(`/api/admin/support/tickets/${ticketId}/messages`);
      setSelectedTicket(result.ticket);
      setMessages(result.messages);
    } finally {
      setThreadLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void request<{ tickets: Ticket[] }>(`/api/admin/support/tickets?status=${statusFilter}`)
      .then(async (result) => {
        if (!active) return;
        setTickets(result.tickets);
        const first = result.tickets[0] ?? null;
        setSelectedId(first?.id ?? null);
        if (first) {
          const thread = await request<{ ticket: Ticket; messages: TicketMessage[] }>(`/api/admin/support/tickets/${first.id}/messages`);
          if (active) {
            setSelectedTicket(thread.ticket);
            setMessages(thread.messages);
          }
        } else {
          setSelectedTicket(null);
          setMessages([]);
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load support tickets.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [statusFilter]);

  async function selectTicket(ticketId: number) {
    setSelectedId(ticketId);
    setError("");
    try {
      await loadThread(ticketId);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load this support conversation.");
    }
  }

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId || !draft.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(`/api/admin/support/tickets/${selectedId}/messages`, {
        method: "POST",
        body: JSON.stringify({ message: draft }),
      });
      setDraft("");
      const chosen = await loadTickets(selectedId);
      if (chosen) await loadThread(chosen.id);
      else {
        setSelectedTicket(null);
        setMessages([]);
      }
      setNotice("Reply sent to the member.");
    } catch (replyError) {
      setError(replyError instanceof Error ? replyError.message : "Could not send this reply.");
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(status: TicketStatus) {
    if (!selectedId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(`/api/admin/support/tickets/${selectedId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      const chosen = await loadTickets(selectedId);
      if (chosen) await loadThread(chosen.id);
      else {
        setSelectedTicket(null);
        setMessages([]);
      }
      setNotice(`Ticket marked ${statusLabels[status].toLowerCase()}.`);
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Could not update the ticket status.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="support-center support-admin">
      <header className="support-heading">
        <div>
          <span className="eyebrow dark-eyebrow">MEMBER CARE</span>
          <h1>Support inbox</h1>
          <p>Review member requests, reply to conversations, and update ticket status.</p>
        </div>
        <label className="support-filter">Filter
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="all">All requests</option>
            {ticketStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
          </select>
        </label>
      </header>

      {error && <div className="support-feedback error" role="alert">{error}</div>}
      {notice && <div className="support-feedback success" role="status">{notice}</div>}

      <div className="support-layout">
        <section className="support-ticket-list" aria-label="Member support requests">
          <div className="support-section-heading"><h2>Requests</h2><span>{tickets.length}</span></div>
          {loading && <p className="support-empty">Loading requests…</p>}
          {!loading && tickets.length === 0 && <p className="support-empty">No requests match this filter.</p>}
          {tickets.map((ticket) => (
            <button
              className={`support-ticket-item${selectedId === ticket.id ? " selected" : ""}`}
              key={ticket.id}
              type="button"
              onClick={() => void selectTicket(ticket.id)}
            >
              <span className="support-ticket-item-top"><strong>{ticket.subject}</strong><span className={`support-status ${ticket.status}`}>{statusLabels[ticket.status]}</span></span>
              <span className="support-ticket-preview">{ticket.member_name} · {ticket.category}</span>
              <span className="support-ticket-meta">{ticket.latest_message || ticket.member_email}</span>
              <span className="support-ticket-meta">Updated {dateLabel(ticket.updated_at)}</span>
            </button>
          ))}
        </section>

        <section className="support-thread" aria-label="Selected support conversation">
          {selectedTicket ? (
            <>
              <header className="support-thread-heading">
                <div><span>{selectedTicket.member_name} · {selectedTicket.member_email}</span><h2>{selectedTicket.subject}</h2><small>#{selectedTicket.id} · {selectedTicket.category}</small></div>
                <label className="support-status-control">Status
                  <select value={selectedTicket.status} disabled={busy} onChange={(event) => void changeStatus(event.target.value as TicketStatus)}>
                    {ticketStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                  </select>
                </label>
              </header>
              <div className="support-messages" aria-live="polite">
                {threadLoading && <p className="support-empty">Loading conversation…</p>}
                {!threadLoading && messages.map((message) => (
                  <article className={`support-message ${message.sender_role}`} key={message.id}>
                    <div className="support-message-byline"><strong>{message.sender_role === "admin" ? `${message.sender_name} · Support` : message.sender_name}</strong><time>{dateLabel(message.created_at)}</time></div>
                    <p>{message.message}</p>
                  </article>
                ))}
              </div>
              {selectedTicket.status === "closed"
                ? <p className="support-closed-note">Reopen this ticket before replying.</p>
                : <form className="support-reply-form" onSubmit={(event) => void sendReply(event)}>
                    <label className="sr-only" htmlFor="support-admin-reply">Reply to member</label>
                    <textarea id="support-admin-reply" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={5000} rows={3} placeholder="Write a reply to the member…" required />
                    <button className="primary-button" type="submit" disabled={busy || draft.trim().length < 2}>{busy ? "Sending…" : "Send reply"}</button>
                  </form>}
            </>
          ) : (
            <div className="support-thread-empty"><span aria-hidden="true">✓</span><h2>Inbox is clear</h2><p>Member requests will appear here when they need help.</p></div>
          )}
        </section>
      </div>
    </section>
  );
}
