import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";
import { Icon } from "../ui/icon";

type TicketStatus = "open" | "in_progress" | "awaiting_member" | "resolved" | "closed";
type TicketCategory = "account" | "billing" | "courses" | "bots" | "signals" | "technical" | "other";
type WidgetView = "home" | "thread" | "new";

type Ticket = {
  id: number;
  subject: string;
  category: TicketCategory;
  status: TicketStatus;
  created_at: string;
  updated_at: string;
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

const categories: Array<{ value: TicketCategory; label: string }> = [
  { value: "account", label: "Account access" },
  { value: "billing", label: "Billing and payments" },
  { value: "courses", label: "Courses and classes" },
  { value: "bots", label: "Bot products" },
  { value: "signals", label: "Trade signals" },
  { value: "technical", label: "Technical issue" },
  { value: "other", label: "Other" },
];

const statusLabels: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  awaiting_member: "Reply received",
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
      ...getAuthHeaders(),
      ...init?.headers,
    },
  });
  const result = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(result.error ?? `Request failed (${response.status}).`);
  return result;
}

export function SupportCenter() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<WidgetView>("home");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [threadLoading, setThreadLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<TicketCategory>("technical");
  const [draft, setDraft] = useState("");
  const launcherRef = useRef<HTMLButtonElement>(null);
  const messageEndRef = useRef<HTMLDivElement>(null);

  const loadTickets = useCallback(async (preferredId?: number | null) => {
    const result = await request<{ tickets: Ticket[] }>("/api/support/tickets");
    setTickets(result.tickets);
    const nextId = preferredId ?? selectedId;
    const chosenId = result.tickets.some((ticket) => ticket.id === nextId)
      ? nextId
      : result.tickets[0]?.id ?? null;
    setSelectedId(chosenId);
    return chosenId;
  }, [selectedId]);

  const loadMessages = useCallback(async (ticketId: number) => {
    setThreadLoading(true);
    try {
      const result = await request<{ messages: TicketMessage[] }>(`/api/support/tickets/${ticketId}/messages`);
      setMessages(result.messages);
    } finally {
      setThreadLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function refreshTickets() {
      try {
        const result = await request<{ tickets: Ticket[] }>("/api/support/tickets");
        if (active) setTickets(result.tickets);
      } catch {
        // Keep the launcher available; show request errors inside the widget when opened.
      }
    }
    void refreshTickets();
    const interval = window.setInterval(() => void refreshTickets(), 60_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeWidget();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, view]);

  async function openWidget() {
    setOpen(true);
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const selected = await loadTickets();
      if (selected) {
        await loadMessages(selected);
      } else {
        setMessages([]);
        setView("home");
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load your support requests.");
    } finally {
      setLoading(false);
    }
  }

  function closeWidget() {
    setOpen(false);
    window.requestAnimationFrame(() => launcherRef.current?.focus());
  }

  async function selectTicket(ticketId: number) {
    setSelectedId(ticketId);
    setView("thread");
    setError("");
    setNotice("");
    try {
      await loadMessages(ticketId);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load this conversation.");
    }
  }

  async function createTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await request<{ ticket: Ticket }>("/api/support/tickets", {
        method: "POST",
        body: JSON.stringify({ subject, category, message: draft }),
      });
      setSubject("");
      setDraft("");
      await loadTickets(result.ticket.id);
      await loadMessages(result.ticket.id);
      setView("thread");
      setNotice("Request sent. We’ll reply in this conversation.");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not submit your request.");
    } finally {
      setBusy(false);
    }
  }

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId || !draft.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(`/api/support/tickets/${selectedId}/messages`, {
        method: "POST",
        body: JSON.stringify({ message: draft }),
      });
      setDraft("");
      await loadMessages(selectedId);
      await loadTickets(selectedId);
      setNotice("Your reply has been sent.");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not send your reply.");
    } finally {
      setBusy(false);
    }
  }

  const selectedTicket = tickets.find((ticket) => ticket.id === selectedId) ?? null;
  const repliesWaiting = tickets.filter(
    (ticket) => ticket.status === "awaiting_member" && ticket.latest_sender_role === "admin",
  ).length;

  return (
    <div className="support-widget">
      {open && (
        <section
          className="support-widget-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="support-widget-title"
        >
          <header className="support-widget-header">
            {view !== "home" ? (
              <button
                className="support-widget-back"
                type="button"
                aria-label="Back to support requests"
                onClick={() => { setView("home"); setError(""); setNotice(""); setDraft(""); }}
              >
                <Icon name="chevron" size={17} />
              </button>
            ) : <span className="support-widget-brand"><Icon name="message" size={18} /></span>}
            <div className="support-widget-title">
              <strong id="support-widget-title">
                {view === "thread" ? selectedTicket?.subject ?? "Conversation" : view === "new" ? "New request" : "AmazonFX Support"}
              </strong>
              <span>{view === "thread" && selectedTicket ? statusLabels[selectedTicket.status] : "How can we help?"}</span>
            </div>
            <button
              className="support-widget-close"
              type="button"
              aria-label="Close support"
              onClick={closeWidget}
            >
              <Icon name="close" size={17} />
            </button>
          </header>

          {error && <div className="support-widget-feedback error" role="alert">{error}</div>}
          {notice && <div className="support-widget-feedback success" role="status">{notice}</div>}

          {view === "home" && (
            <div className="support-widget-home">
              <div className="support-widget-welcome">
                <span className="support-widget-welcome-icon"><Icon name="message" size={20} /></span>
                <h2>Need a hand?</h2>
                <p>Send us a message and keep track of the conversation here.</p>
                <button className="primary-button" type="button" onClick={() => { setView("new"); setSubject(""); setCategory("technical"); setDraft(""); setError(""); setNotice(""); }}>
                  <Icon name="plus" size={15} /> Start a conversation
                </button>
              </div>
              <div className="support-widget-request-list">
                <div className="support-widget-section-title"><strong>Your conversations</strong><span>{tickets.length}</span></div>
                {loading && <p className="support-widget-empty">Loading requests…</p>}
                {!loading && tickets.length === 0 && <p className="support-widget-empty">Your messages to support will appear here.</p>}
                {tickets.map((ticket) => (
                  <button className="support-widget-ticket" key={ticket.id} type="button" onClick={() => void selectTicket(ticket.id)}>
                    <span className="support-widget-ticket-icon"><Icon name="message" size={15} /></span>
                    <span className="support-widget-ticket-copy">
                      <strong>{ticket.subject}</strong>
                      <small>{ticket.latest_message || categories.find((item) => item.value === ticket.category)?.label}</small>
                      <small>{dateLabel(ticket.updated_at)}</small>
                    </span>
                    {ticket.status === "awaiting_member" && ticket.latest_sender_role === "admin"
                      ? <span className="support-widget-new-reply" aria-label="New support reply">New</span>
                      : <span className={`support-status ${ticket.status}`}>{statusLabels[ticket.status]}</span>}
                  </button>
                ))}
              </div>
              <p className="support-widget-privacy">Never send your password or payment card details.</p>
            </div>
          )}

          {view === "new" && (
            <form className="support-widget-form" onSubmit={(event) => void createTicket(event)}>
              <p>Tell us what’s going on. Our team will reply here.</p>
              <label>Topic<select value={category} onChange={(event) => setCategory(event.target.value as TicketCategory)}>
                {categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select></label>
              <label>Subject<input value={subject} onChange={(event) => setSubject(event.target.value)} minLength={5} maxLength={160} placeholder="What do you need help with?" required /></label>
              <label>Message<textarea value={draft} onChange={(event) => setDraft(event.target.value)} minLength={10} maxLength={5000} rows={6} placeholder="Share a few details so we can help…" required /></label>
              <button className="primary-button" type="submit" disabled={busy}>{busy ? "Sending…" : "Send message"}</button>
            </form>
          )}

          {view === "thread" && (
            <>
              <div className="support-widget-messages" aria-live="polite">
                {threadLoading && <p className="support-widget-empty">Loading conversation…</p>}
                {!threadLoading && messages.map((message) => (
                  <article className={`support-widget-message ${message.sender_role}`} key={message.id}>
                    <div className="support-widget-message-meta">
                      <strong>{message.sender_role === "admin" ? "AmazonFX Support" : "You"}</strong>
                      <time>{dateLabel(message.created_at)}</time>
                    </div>
                    <p>{message.message}</p>
                  </article>
                ))}
                <div ref={messageEndRef} />
              </div>
              {selectedTicket?.status === "closed"
                ? <div className="support-widget-closed">This request is closed. Start a new conversation if you still need help.</div>
                : <form className="support-widget-reply" onSubmit={(event) => void sendReply(event)}>
                    <label className="sr-only" htmlFor="support-widget-reply">Write a reply</label>
                    <textarea id="support-widget-reply" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={5000} rows={2} placeholder="Write a reply…" required />
                    <button className="primary-button" type="submit" aria-label="Send reply" disabled={busy || draft.trim().length < 2}>
                      {busy ? "…" : <Icon name="send" size={16} />}
                    </button>
                  </form>}
            </>
          )}
        </section>
      )}

      <button
        className={`support-widget-launcher${open ? " open" : ""}`}
        ref={launcherRef}
        type="button"
        aria-label={open ? "Close support widget" : repliesWaiting ? `Open support, ${repliesWaiting} new replies` : "Open support"}
        aria-expanded={open}
        onClick={() => {
          if (open) closeWidget();
          else void openWidget();
        }}
      >
        <Icon name={open ? "close" : "message"} size={21} />
        {!open && repliesWaiting > 0 && <span className="support-widget-badge">{repliesWaiting > 9 ? "9+" : repliesWaiting}</span>}
      </button>
    </div>
  );
}
