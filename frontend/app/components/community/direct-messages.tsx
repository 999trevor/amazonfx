import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch } from "../../lib/auth-utils";
import { Icon } from "../ui/icon";

interface Conversation {
  id: number;
  other_public_id: string;
  last_message_at: string | null;
  last_message: string | null;
  unread_count: number;
}

interface Message {
  id: number;
  content: string;
  is_read: boolean;
  created_at: string;
  is_mine: boolean;
  sender_public_id: string;
}

interface DirectMessagesProps {
  focusLookup?: boolean;
  onSelectedMemberChange?: (publicId: string | null) => void;
  onUnreadCountChange?: (count: number) => void;
}

async function sessionFetch(input: RequestInfo | URL, init?: RequestInit) {
  const response = await authenticatedFetch(input, init);
  if (!response.ok) {
    const result = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(result.error ?? `Request failed (${response.status}).`);
  }
  return response;
}

function formatConversationTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const isToday = date.toDateString() === new Date().toDateString();
  return date.toLocaleString([], isToday
    ? { hour: "numeric", minute: "2-digit" }
    : { month: "short", day: "numeric" });
}

export function DirectMessages({
  focusLookup = false,
  onSelectedMemberChange,
  onUnreadCountChange,
}: DirectMessagesProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [publicId, setPublicId] = useState("");
  const [lookupId, setLookupId] = useState("");
  const [messageText, setMessageText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [conversationQuery, setConversationQuery] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lookupInputRef = useRef<HTMLInputElement>(null);
  const selectedConversation = conversations.find((conversation) => conversation.id === selectedId) ?? null;
  const visibleConversations = conversations.filter((conversation) => {
    const query = conversationQuery.trim().toLowerCase();
    return !query || conversation.other_public_id.toLowerCase().includes(query)
      || (conversation.last_message ?? "").toLowerCase().includes(query);
  });

  const fetchConversations = useCallback(async () => {
    const response = await sessionFetch(`${API_URL}/api/social/conversations?limit=100`);
    const data = await response.json() as { conversations: Conversation[] };
    setConversations(data.conversations);
  }, []);

  const fetchMessages = useCallback(async (conversationId: number) => {
    const response = await sessionFetch(
      `${API_URL}/api/social/conversations/${conversationId}/messages?limit=200`,
    );
    const data = await response.json() as { messages: Message[] };
    setMessages(data.messages);
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [idResponse, conversationsResponse] = await Promise.all([
          sessionFetch(`${API_URL}/api/social/member-id`),
          sessionFetch(`${API_URL}/api/social/conversations?limit=100`),
        ]);
        const [idData, conversationsData] = await Promise.all([
          idResponse.json() as Promise<{ public_id: string }>,
          conversationsResponse.json() as Promise<{ conversations: Conversation[] }>,
        ]);
        if (active) {
          setPublicId(idData.public_id);
          setConversations(conversationsData.conversations);
        }
      } catch (requestError) {
        if (active) setError(requestError instanceof Error ? requestError.message : "Could not load messages.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (selectedId === null) {
      setMessages([]);
      return;
    }
    let active = true;
    const load = async () => {
      try {
        const response = await sessionFetch(`${API_URL}/api/social/conversations/${selectedId}/messages?limit=200`);
        const data = await response.json() as { messages: Message[] };
        if (active) setMessages(data.messages);
        await sessionFetch(`${API_URL}/api/social/conversations/${selectedId}/read`, { method: "POST" });
        await fetchConversations();
      } catch (requestError) {
        if (active) setError(requestError instanceof Error ? requestError.message : "Could not load this conversation.");
      }
    };
    void load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 8000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [selectedId, fetchConversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    onSelectedMemberChange?.(selectedConversation?.other_public_id ?? null);
  }, [onSelectedMemberChange, selectedConversation?.other_public_id]);

  useEffect(() => {
    onUnreadCountChange?.(conversations.reduce((total, conversation) => total + Number(conversation.unread_count || 0), 0));
  }, [conversations, onUnreadCountChange]);

  useEffect(() => {
    if (focusLookup && !loading) lookupInputRef.current?.focus();
  }, [focusLookup, loading]);

  async function copyMemberId() {
    try {
      await navigator.clipboard.writeText(publicId);
      setNotice("Your member ID was copied.");
    } catch {
      setError("Could not copy the ID. Select and copy it manually.");
    }
  }

  async function startConversation(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      const lookup = await sessionFetch(
        `${API_URL}/api/social/members/lookup?public_id=${encodeURIComponent(lookupId.trim())}`,
      );
      const { member } = await lookup.json() as { member: { public_id: string } };
      const response = await sessionFetch(`${API_URL}/api/social/conversations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ public_id: member.public_id }),
      });
      const result = await response.json() as { conversation_id: number };
      await fetchConversations();
      setSelectedId(result.conversation_id);
      setLookupId("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not start a conversation.");
    }
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    if (!selectedId || !messageText.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      await sessionFetch(`${API_URL}/api/social/conversations/${selectedId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: messageText }),
      });
      setMessageText("");
      await Promise.all([fetchMessages(selectedId), fetchConversations()]);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not send this message.");
    } finally {
      setSending(false);
    }
  }

  async function archiveConversation(conversationId: number) {
    setError("");
    try {
      await sessionFetch(`${API_URL}/api/social/conversations/${conversationId}/archive`, { method: "POST" });
      setSelectedId(null);
      await fetchConversations();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not archive this conversation.");
    }
  }

  if (loading) return <div className="dm-loading">Loading your private chats...</div>;

  return (
    <section className="dm-workspace" aria-label="Private messages">
      <aside className={`dm-sidebar${selectedId !== null ? " dm-mobile-hidden" : ""}`}>
        <header className="dm-sidebar-header">
          <div>
            <span className="dm-eyebrow">PRIVATE COMMUNITY</span>
            <h2>Messages</h2>
          </div>
          <span className="dm-count">{conversations.length}</span>
        </header>
        <div className="dm-own-id">
          <span>Your member ID</span>
          <div><strong>{publicId || "Unavailable"}</strong><button type="button" onClick={() => void copyMemberId()} disabled={!publicId}>Copy</button></div>
          <small>Share this ID so others can find you. Your name and location stay private here.</small>
        </div>
        <form className="dm-start-form" onSubmit={startConversation}>
          <label htmlFor="dm-member-id">Start a private chat</label>
          <div>
            <input ref={lookupInputRef} id="dm-member-id" value={lookupId} onChange={(event) => setLookupId(event.target.value)} placeholder="Enter exact ID (FX-...)" autoComplete="off" />
            <button type="submit" disabled={!lookupId.trim()}>Find</button>
          </div>
        </form>
        <label className="dm-search">
          <Icon name="search" size={15} />
          <input
            type="search"
            value={conversationQuery}
            onChange={(event) => setConversationQuery(event.target.value)}
            placeholder="Search private chats"
            aria-label="Search conversations"
          />
        </label>
        <div className="dm-conversation-list">
          {visibleConversations.length ? visibleConversations.map((conversation) => (
            <button
              type="button"
              key={conversation.id}
              className={`dm-conversation${selectedId === conversation.id ? " active" : ""}`}
              onClick={() => { setError(""); setSelectedId(conversation.id); }}
            >
              <span className="dm-avatar">{conversation.other_public_id.slice(-2)}</span>
              <span className="dm-conversation-copy">
                <strong>{conversation.other_public_id}</strong>
                <small>{conversation.last_message || "Start your conversation"}</small>
              </span>
              <span className="dm-conversation-time">{formatConversationTime(conversation.last_message_at)}</span>
              {Number(conversation.unread_count) > 0 && <span className="dm-unread">{conversation.unread_count}</span>}
            </button>
          )) : <p className="dm-empty-list">{conversations.length ? "No conversations match that search." : "No chats yet. Start one with a member ID."}</p>}
        </div>
      </aside>

      <main className={`dm-chat${selectedId === null ? " dm-mobile-hidden" : ""}`}>
        {selectedConversation ? <>
          <header className="dm-chat-header">
            <button className="dm-back" type="button" onClick={() => setSelectedId(null)} aria-label="Back to chats">←</button>
            <span className="dm-avatar">{selectedConversation.other_public_id.slice(-2)}</span>
            <div><strong>{selectedConversation.other_public_id}</strong><small>Private conversation</small></div>
            <button className="dm-archive" type="button" onClick={() => void archiveConversation(selectedConversation.id)}>Archive</button>
          </header>
          <div className="dm-messages">
            {messages.length ? messages.map((message) => (
              <article key={message.id} className={`dm-message${message.is_mine ? " mine" : ""}`}>
                <p>{message.content}</p>
                <time dateTime={message.created_at}>{new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
              </article>
            )) : <div className="dm-chat-empty"><span>✦</span><strong>Say hello</strong><p>Messages here are private between you and this member.</p></div>}
            <div ref={messagesEndRef} />
          </div>
          <form className="dm-compose" onSubmit={sendMessage}>
            <textarea
              aria-label="Message"
              value={messageText}
              onChange={(event) => setMessageText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder="Write a message…"
              maxLength={4000}
              rows={1}
            />
            <button type="submit" disabled={!messageText.trim() || sending}>{sending ? "Sending..." : "Send"}</button>
          </form>
        </> : (
          <div className="dm-chat-empty dm-no-selection">
            <span>✦</span><strong>Your private space</strong>
            <p>Choose a conversation or enter a member ID to start chatting.</p>
          </div>
        )}
      </main>
      {(error || notice) && (
        <div className={`dm-feedback${error ? " error" : ""}`} role={error ? "alert" : "status"}>
          <span>{error || notice}</span>
          <button type="button" aria-label="Dismiss message" onClick={() => { setError(""); setNotice(""); }}>×</button>
        </div>
      )}
    </section>
  );
}
