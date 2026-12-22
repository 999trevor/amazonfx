import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { io, type Socket } from "socket.io-client";
import { API_URL } from "../../lib/api";
import { authenticatedFetch, clearAuthData, getAuthToken } from "../../lib/auth-utils";
import { Icon } from "../ui/icon";

interface ChatRoom {
  id: string;
  label: string;
}

interface ChatMessage {
  id: string | number;
  room_id: string;
  content: string;
  created_at: string;
  sender_public_id: string;
}

interface ChatPage {
  messages: ChatMessage[];
  pagination: {
    has_more: boolean;
    next_before_id: string | number | null;
  };
}

interface ChatAck {
  ok: boolean;
  code?: string;
  error?: string;
  message?: ChatMessage;
}

export interface CommunityChatPresence {
  members: string[];
  online_count: number;
}

type ChatSocket = Socket;
type ConnectionState = "checking" | "connecting" | "connected" | "disconnected" | "unavailable";

const defaultRooms: ChatRoom[] = [
  { id: "global", label: "Global Chat" },
  { id: "general_discussion", label: "General Discussion" },
  { id: "market_analysis", label: "Market Analysis" },
  { id: "trading_strategies", label: "Trading Strategies" },
  { id: "news_and_events", label: "News & Events" },
  { id: "tools_and_resources", label: "Tools & Resources" },
];

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const byId = new Map(current.map((message) => [String(message.id), message]));
  for (const message of incoming) byId.set(String(message.id), message);
  return [...byId.values()].sort((first, second) => {
    const firstId = BigInt(first.id);
    const secondId = BigInt(second.id);
    return firstId < secondId ? -1 : firstId > secondId ? 1 : 0;
  });
}

function isChatMessage(value: unknown): value is ChatMessage {
  return !!value
    && typeof value === "object"
    && "id" in value
    && (typeof value.id === "string" || typeof value.id === "number")
    && "room_id" in value
    && typeof value.room_id === "string"
    && "content" in value
    && typeof value.content === "string"
    && "created_at" in value
    && typeof value.created_at === "string"
    && "sender_public_id" in value
    && typeof value.sender_public_id === "string";
}

function getChatAck(value: unknown): ChatAck | null {
  if (!value || typeof value !== "object" || !("ok" in value) || typeof value.ok !== "boolean") {
    return null;
  }
  return {
    ok: value.ok,
    code: "code" in value && typeof value.code === "string" ? value.code : undefined,
    error: "error" in value && typeof value.error === "string" ? value.error : undefined,
    message: "message" in value && isChatMessage(value.message) ? value.message : undefined,
  };
}

function getPresenceUpdate(value: unknown): CommunityChatPresence | null {
  if (
    !value ||
    typeof value !== "object" ||
    !("members" in value) ||
    !Array.isArray(value.members) ||
    !value.members.every((member) => typeof member === "string") ||
    !("online_count" in value) ||
    typeof value.online_count !== "number" ||
    !Number.isSafeInteger(value.online_count) ||
    value.online_count < 0
  ) {
    return null;
  }
  return { members: value.members, online_count: value.online_count };
}

function getSocketErrorCode(error: Error) {
  if (!("data" in error) || !error.data || typeof error.data !== "object" || !("code" in error.data)) {
    return null;
  }
  return typeof error.data.code === "string" ? error.data.code : null;
}

function formatMessageTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], { hour: "numeric", minute: "2-digit" });
}

function redirectToAuthentication() {
  clearAuthData();
  window.location.assign("/");
}

export function LiveChat({
  onPresenceChange,
}: {
  onPresenceChange?: (presence: CommunityChatPresence | null) => void;
}) {
  const [rooms, setRooms] = useState(defaultRooms);
  const [roomId, setRoomId] = useState("global");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pagination, setPagination] = useState<ChatPage["pagination"]>({
    has_more: false,
    next_before_id: null,
  });
  const [connection, setConnection] = useState<ConnectionState>("checking");
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [ownPublicId, setOwnPublicId] = useState("");
  const [reportingMessageId, setReportingMessageId] = useState<string | null>(null);
  const [reportedMessageIds, setReportedMessageIds] = useState<Set<string>>(() => new Set());
  const [reportReason, setReportReason] = useState("inappropriate");
  const [reportDescription, setReportDescription] = useState("");
  const [reportError, setReportError] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const socketRef = useRef<ChatSocket | null>(null);
  const roomIdRef = useRef(roomId);
  const messageListRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const requestIdRef = useRef(0);

  roomIdRef.current = roomId;
  const activeRoom = rooms.find((room) => room.id === roomId) ?? defaultRooms[0];

  const loadMessages = useCallback(async (targetRoomId: string, beforeId?: string | number | null) => {
    const query = new URLSearchParams({ limit: "50" });
    if (beforeId != null) query.set("before_id", String(beforeId));
    const response = await authenticatedFetch(
      `${API_URL}/api/community/chat/${encodeURIComponent(targetRoomId)}/messages?${query}`,
    );
    const data = await response.json().catch(() => ({})) as ChatPage & { error?: string };
    if (!response.ok) throw new Error(data.error ?? "Could not load Community messages.");
    if (roomIdRef.current !== targetRoomId) return;
    setMessages((current) => mergeMessages(current, data.messages ?? []));
    setPagination(data.pagination ?? { has_more: false, next_before_id: null });
  }, []);

  useEffect(() => {
    let active = true;
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError("");
    setMessages([]);
    setPagination({ has_more: false, next_before_id: null });
    setReportingMessageId(null);
    setReportError("");

    void loadMessages(roomId).catch((requestError: unknown) => {
      if (active && requestId === requestIdRef.current) {
        setError(requestError instanceof Error ? requestError.message : "Could not load Community messages.");
      }
    }).finally(() => {
      if (active && requestId === requestIdRef.current) setLoading(false);
    });

    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit("chat:join", { roomId }, (payload: unknown) => {
        const result = getChatAck(payload);
        if (!result) {
          setError("Could not join this room.");
          return;
        }
        if (result.code === "SESSION_INVALID") redirectToAuthentication();
        if (!result.ok && result.error) setError(result.error);
        if (result.ok) void loadMessages(roomId).catch((requestError: unknown) => {
          if (roomIdRef.current === roomId) {
            setError(requestError instanceof Error ? requestError.message : "Could not refresh messages.");
          }
        });
      });
    }

    return () => { active = false; };
  }, [roomId, loadMessages]);

  useEffect(() => {
    let active = true;
    let socket: ChatSocket | null = null;

    async function connect() {
      try {
        const [statusResponse, roomsResponse, memberResponse] = await Promise.all([
          authenticatedFetch(`${API_URL}/api/community/chat/status`),
          authenticatedFetch(`${API_URL}/api/community/chat/rooms`),
          authenticatedFetch(`${API_URL}/api/social/member-id`),
        ]);
        if (!statusResponse.ok || !roomsResponse.ok || !memberResponse.ok) {
          throw new Error("Community chat could not be initialized.");
        }
        const status = await statusResponse.json() as { realtime_available?: boolean };
        const roomData = await roomsResponse.json() as { rooms?: ChatRoom[] };
        const memberData = await memberResponse.json() as { public_id?: string };
        if (!active) return;
        if (roomData.rooms?.length) setRooms(roomData.rooms);
        if (memberData.public_id) setOwnPublicId(memberData.public_id);
        if (!status.realtime_available) {
          setConnection("unavailable");
          onPresenceChange?.(null);
          return;
        }

        setConnection("connecting");
        socket = io(
          API_URL || window.location.origin,
          {
            path: "/api/community/socket.io",
            withCredentials: true,
            autoConnect: false,
            auth: (callback) => callback({ token: getAuthToken() }),
          },
        );
        socketRef.current = socket;
        socket.on("connect", () => {
          if (!active) return;
          setConnection("connected");
          setError((current) => current.startsWith("Live chat disconnected.") ? "" : current);
          socket?.emit("chat:join", { roomId: roomIdRef.current }, (payload: unknown) => {
            const result = getChatAck(payload);
            if (!result) {
              setError("Could not join this room.");
              return;
            }
            if (result.code === "SESSION_INVALID") redirectToAuthentication();
            if (!result.ok && result.error) setError(result.error);
            if (result.ok) {
              void loadMessages(roomIdRef.current).catch((requestError: unknown) => {
                setError(requestError instanceof Error ? requestError.message : "Could not refresh messages.");
              });
            }
          });
        });
        socket.on("disconnect", () => {
          if (active) {
            setConnection("disconnected");
            setSending(false);
            onPresenceChange?.(null);
          }
        });
        socket.on("connect_error", (connectError: Error) => {
          if (!active) return;
          if (getSocketErrorCode(connectError) === "AUTH_REQUIRED") {
            redirectToAuthentication();
            return;
          }
          setConnection("disconnected");
          setError("Live chat disconnected. Reconnecting…");
        });
        socket.on("chat:message", (payload: unknown) => {
          if (!isChatMessage(payload)) return;
          if (payload.room_id === roomIdRef.current) {
            setMessages((current) => mergeMessages(current, [payload]));
          }
        });
        socket.on("chat:message_removed", (payload: unknown) => {
          if (!payload || typeof payload !== "object" || !("id" in payload)) return;
          const removedId = String(payload.id);
          setMessages((current) => current.filter((message) => String(message.id) !== removedId));
        });
        socket.on("chat:session_expired", redirectToAuthentication);
        socket.on("chat:service_status", (payload: unknown) => {
          if (!payload || typeof payload !== "object" || !("available" in payload)) return;
          if (payload.available === false) {
            setConnection("unavailable");
            setSending(false);
            onPresenceChange?.(null);
            setError("Live chat is temporarily unavailable.");
          } else if (payload.available === true && socket?.connected) {
            setConnection("connected");
            setError((current) => current === "Live chat is temporarily unavailable." ? "" : current);
          }
        });
        socket.on("presence:update", (payload: unknown) => {
          const presence = getPresenceUpdate(payload);
          if (presence) onPresenceChange?.(presence);
        });
        socket.connect();
      } catch (requestError) {
        if (active) {
          setConnection("unavailable");
          onPresenceChange?.(null);
          setError(requestError instanceof Error ? requestError.message : "Community chat is unavailable.");
        }
      }
    }

    void connect();
    return () => {
      active = false;
      onPresenceChange?.(null);
      socket?.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [loadMessages, onPresenceChange]);

  useEffect(() => {
    if (!stickToBottomRef.current) return;
    messageListRef.current?.scrollTo({ top: messageListRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  async function loadOlderMessages() {
    if (!pagination.has_more || pagination.next_before_id == null || loadingOlder) return;
    setLoadingOlder(true);
    try {
      await loadMessages(roomId, pagination.next_before_id);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load older messages.");
    } finally {
      setLoadingOlder(false);
    }
  }

  async function reportMessage(event: FormEvent, message: ChatMessage) {
    event.preventDefault();
    if (reportSubmitting) return;
    setReportSubmitting(true);
    setReportError("");
    try {
      const response = await authenticatedFetch(`${API_URL}/api/moderation/reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportable_type: "chat_message",
          reportable_id: message.id,
          reason: reportReason,
          description: reportDescription.trim() || undefined,
        }),
      });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not report this message.");
      setReportedMessageIds((current) => new Set(current).add(String(message.id)));
      setReportingMessageId(null);
      setReportDescription("");
    } catch (requestError) {
      setReportError(requestError instanceof Error ? requestError.message : "Could not report this message.");
    } finally {
      setReportSubmitting(false);
    }
  }

  function sendMessage(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    const socket = socketRef.current;
    if (!content || sending) return;
    if (!socket?.connected) {
      setError("Connect to live chat before sending a message.");
      return;
    }

    setSending(true);
    setError("");
    socket.emit("chat:send", { roomId, content }, (payload: unknown) => {
      const result = getChatAck(payload);
      if (!result) {
        setError("Could not send this message.");
        setSending(false);
        return;
      }
      if (result.code === "SESSION_INVALID") redirectToAuthentication();
      if (result.code === "CHAT_UNAVAILABLE") {
        setConnection("unavailable");
        onPresenceChange?.(null);
      }
      if (!result.ok) {
        setError(result.error ?? "Could not send this message.");
      } else {
        setDraft("");
        const sentMessage = result.message;
        if (sentMessage) setMessages((current) => mergeMessages(current, [sentMessage]));
      }
      setSending(false);
    });
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <section className="community-chat" aria-label="Community live chat">
      <header className="community-chat-header">
        <div>
          <span className="community-kicker">ROOM CHAT</span>
          <h2>{activeRoom.label}</h2>
        </div>
        <span className={`community-chat-connection is-${connection}`} role="status">
          <span />
          {connection === "connected" ? "LIVE" : connection === "connecting" || connection === "checking"
            ? "CONNECTING" : connection === "unavailable" ? "UNAVAILABLE" : "RECONNECTING"}
        </span>
      </header>

      <nav className="community-chat-rooms" aria-label="Chat rooms">
        {rooms.map((room) => (
          <button
            type="button"
            key={room.id}
            className={room.id === roomId ? "active" : ""}
            aria-pressed={room.id === roomId}
            onClick={() => setRoomId(room.id)}
          >
            {room.label}
          </button>
        ))}
      </nav>

      {connection === "unavailable" && (
        <div className="community-chat-notice" role="status">
          Live delivery is unavailable right now. Existing messages remain available when the service is restored.
        </div>
      )}
      {error && <div className="community-chat-error" role="alert">{error}</div>}

      <div
        className="community-chat-messages"
        ref={messageListRef}
        onScroll={(event) => {
          const element = event.currentTarget;
          stickToBottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 72;
        }}
        aria-live="polite"
        aria-relevant="additions"
      >
        {pagination.has_more && (
          <button
            className="community-chat-load-older"
            type="button"
            onClick={() => void loadOlderMessages()}
            disabled={loadingOlder}
          >
            {loadingOlder ? "Loading…" : "Load older messages"}
          </button>
        )}
        {loading ? (
          <p className="community-chat-state">Loading messages…</p>
        ) : messages.length ? (
          messages.map((message) => (
            <article className="community-chat-message" key={message.id}>
              <span className="community-generated-avatar small" aria-hidden="true">
                {message.sender_public_id.slice(-2)}
              </span>
              <div className="community-chat-message-body">
                <header>
                  <strong>{message.sender_public_id}</strong>
                  <div className="community-chat-message-actions">
                    <time dateTime={message.created_at}>{formatMessageTime(message.created_at)}</time>
                    {ownPublicId && message.sender_public_id !== ownPublicId && (
                      reportedMessageIds.has(String(message.id)) ? (
                        <small className="community-chat-reported">Reported</small>
                      ) : (
                        <button
                          type="button"
                          className="community-chat-report-button"
                          onClick={() => {
                            setReportingMessageId((current) => current === String(message.id) ? null : String(message.id));
                            setReportError("");
                          }}
                        >
                          Report
                        </button>
                      )
                    )}
                  </div>
                </header>
                <p>{message.content}</p>
                {reportingMessageId === String(message.id) && (
                  <form className="community-chat-report-form" onSubmit={(event) => void reportMessage(event, message)}>
                    <label>
                      Reason
                      <select value={reportReason} onChange={(event) => setReportReason(event.target.value)}>
                        <option value="inappropriate">Inappropriate content</option>
                        <option value="harassment">Harassment</option>
                        <option value="spam">Spam</option>
                        <option value="misleading">Misleading</option>
                        <option value="scam">Scam</option>
                        <option value="other">Other</option>
                      </select>
                    </label>
                    <label>
                      Details (optional)
                      <textarea
                        maxLength={500}
                        value={reportDescription}
                        onChange={(event) => setReportDescription(event.target.value)}
                        rows={2}
                      />
                    </label>
                    {reportError && <small className="community-chat-report-error" role="alert">{reportError}</small>}
                    <div>
                      <button type="submit" disabled={reportSubmitting}>
                        {reportSubmitting ? "Sending…" : "Submit report"}
                      </button>
                      <button type="button" onClick={() => setReportingMessageId(null)}>Cancel</button>
                    </div>
                  </form>
                )}
              </div>
            </article>
          ))
        ) : (
          <div className="community-chat-empty">
            <span className="community-placeholder-icon"><Icon name="message" size={22} /></span>
            <strong>No messages in this room yet</strong>
            <p>Start the discussion. Your public FX ID is the only identity shown.</p>
          </div>
        )}
      </div>

      <form className="community-chat-composer" onSubmit={sendMessage}>
        <label className="community-chat-composer-field">
          <span className="visually-hidden">Write a Community message</span>
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            maxLength={2000}
            rows={2}
            placeholder={connection === "connected" ? `Message ${activeRoom.label}…` : "Waiting for live chat…"}
            disabled={connection !== "connected"}
          />
          <small>Enter to send · Shift+Enter for a new line · {draft.length}/2000</small>
        </label>
        <button type="submit" disabled={!draft.trim() || sending || connection !== "connected"} aria-label="Send message">
          <Icon name="send" size={16} />
        </button>
      </form>
    </section>
  );
}
