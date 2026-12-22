import { useCallback, useEffect, useState, type FormEvent } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch } from "../../lib/auth-utils";
import { Icon } from "../ui/icon";

export type RoomCategory =
  | "market_analysis"
  | "trading_strategies"
  | "news_and_events"
  | "tools_and_resources"
  | "general_discussion";

interface ForumCategory {
  category: RoomCategory;
  label: string;
  thread_count: number;
}

interface RoomCategoryOption {
  category: RoomCategory;
  label: string;
  thread_count?: number;
}

interface RoomThread {
  id: number;
  title: string;
  description: string | null;
  category: RoomCategory;
  creator_name: string;
  created_at: string;
  reply_count: number;
  is_locked: boolean;
}

interface RoomReply {
  id: number;
  user_name: string;
  content: string;
  created_at: string;
  is_solution: boolean;
}

export interface TrendingThread {
  id: number;
  title: string;
  category: RoomCategory;
  reply_count: number;
}

const fallbackRooms: RoomCategoryOption[] = [
  { category: "general_discussion", label: "General Discussion" },
  { category: "market_analysis", label: "Market Analysis" },
  { category: "trading_strategies", label: "Trading Strategies" },
  { category: "news_and_events", label: "News & Events" },
  { category: "tools_and_resources", label: "Tools & Resources" },
];

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await authenticatedFetch(url, init);
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error ?? `Request failed (${response.status}).`);
  }
  return response.json() as Promise<T>;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function TradingRoomsPanel({
  category,
  focusedThreadId,
  onCategoryChange,
  onFocusedThreadChange,
}: {
  category: RoomCategory;
  focusedThreadId: number | null;
  onCategoryChange: (category: RoomCategory) => void;
  onFocusedThreadChange: (threadId: number | null) => void;
}) {
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState("");
  const [threads, setThreads] = useState<RoomThread[]>([]);
  const [threadsLoading, setThreadsLoading] = useState(true);
  const [threadsError, setThreadsError] = useState("");
  const [thread, setThread] = useState<RoomThread | null>(null);
  const [replies, setReplies] = useState<RoomReply[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [replyText, setReplyText] = useState("");
  const [threadTitle, setThreadTitle] = useState("");
  const [threadDescription, setThreadDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [replyError, setReplyError] = useState("");
  const [replySending, setReplySending] = useState(false);

  const loadCategories = useCallback(async () => {
    setCategoriesError("");
    try {
      const data = await requestJson<{ categories?: ForumCategory[] }>(`${API_URL}/api/forums`);
      setCategories(data.categories ?? []);
    } catch (error) {
      setCategoriesError(error instanceof Error ? error.message : "Discussion rooms could not be loaded.");
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const loadThreads = useCallback(async () => {
    setThreadsLoading(true);
    setThreadsError("");
    try {
      const data = await requestJson<{ threads?: RoomThread[] }>(
        `${API_URL}/api/forums/${category}/threads?sort=recent&limit=30&offset=0`,
      );
      setThreads(data.threads ?? []);
    } catch (error) {
      setThreadsError(error instanceof Error ? error.message : "Discussions could not be loaded.");
    } finally {
      setThreadsLoading(false);
    }
  }, [category]);

  const loadThread = useCallback(async (threadId: number) => {
    setDetailLoading(true);
    setDetailError("");
    try {
      const data = await requestJson<{ thread: RoomThread; replies?: RoomReply[] }>(
        `${API_URL}/api/forums/threads/${threadId}`,
      );
      setThread(data.thread);
      setReplies(data.replies ?? []);
    } catch (error) {
      setThread(null);
      setReplies([]);
      setDetailError(error instanceof Error ? error.message : "Discussion could not be loaded.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    if (focusedThreadId === null) {
      setThread(null);
      setReplies([]);
      setDetailError("");
      return;
    }
    void loadThread(focusedThreadId);
  }, [focusedThreadId, loadThread]);

  async function createThread(event: FormEvent) {
    event.preventDefault();
    if (!threadTitle.trim() || creating) return;
    setCreating(true);
    setCreateError("");
    try {
      const result = await requestJson<{ threadId: number }>(`${API_URL}/api/forums/${category}/threads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: threadTitle.trim(), description: threadDescription.trim() }),
      });
      setThreadTitle("");
      setThreadDescription("");
      setShowCreateForm(false);
      await loadThreads();
      onFocusedThreadChange(result.threadId);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : "Discussion could not be created.");
    } finally {
      setCreating(false);
    }
  }

  async function addReply(event: FormEvent) {
    event.preventDefault();
    if (!focusedThreadId || !replyText.trim() || replySending) return;
    setReplySending(true);
    setReplyError("");
    try {
      await requestJson(`${API_URL}/api/forums/threads/${focusedThreadId}/replies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: replyText.trim() }),
      });
      setReplyText("");
      await loadThread(focusedThreadId);
      await loadThreads();
    } catch (error) {
      setReplyError(error instanceof Error ? error.message : "Reply could not be sent.");
    } finally {
      setReplySending(false);
    }
  }

  const categoryLabel = categories.find((item) => item.category === category)?.label
    ?? fallbackRooms.find((item) => item.category === category)?.label
    ?? "Trading discussions";
  const roomOptions: RoomCategoryOption[] = categories.length ? categories : fallbackRooms;

  return (
    <section className="trading-rooms-panel">
      <div className="rooms-intro">
        <div>
          <span className="community-kicker">EXISTING FORUMS</span>
          <h2>{focusedThreadId && thread ? thread.title : categoryLabel}</h2>
          <p>Threaded discussions from the existing forums. These rooms are not live chat.</p>
        </div>
        <button type="button" className="community-action-button" onClick={() => { setShowCreateForm((open) => !open); setCreateError(""); }}>
          <Icon name="plus" size={15} />
          Start discussion
        </button>
      </div>

      {categoriesLoading ? (
        <div className="community-panel-state">Loading discussion categories…</div>
      ) : categoriesError ? (
        <div className="community-panel-error" role="alert">{categoriesError}</div>
      ) : (
        <nav className="room-category-tabs" aria-label="Discussion categories">
          {roomOptions.map((room) => (
            <button
              type="button"
              key={room.category}
              className={category === room.category ? "active" : ""}
              onClick={() => onCategoryChange(room.category)}
            >
              {room.label.replace(/^[^\p{L}\p{N}]+/u, "")}
              {room.thread_count !== undefined && <span>{room.thread_count}</span>}
            </button>
          ))}
        </nav>
      )}

      {showCreateForm && (
        <form className="room-create-form" onSubmit={(event) => void createThread(event)}>
          <label>
            Discussion title
            <input value={threadTitle} onChange={(event) => setThreadTitle(event.target.value)} maxLength={255} required />
          </label>
          <label>
            Details <span>optional</span>
            <textarea value={threadDescription} onChange={(event) => setThreadDescription(event.target.value)} rows={3} />
          </label>
          {createError && <p className="community-panel-error" role="alert">{createError}</p>}
          <div className="room-form-actions">
            <button type="button" className="community-subtle-button" onClick={() => setShowCreateForm(false)}>Cancel</button>
            <button type="submit" className="community-action-button" disabled={!threadTitle.trim() || creating}>
              {creating ? "Posting…" : "Post discussion"}
            </button>
          </div>
        </form>
      )}

      {focusedThreadId !== null ? (
        <div className="room-thread-detail">
          <button type="button" className="community-back-button" onClick={() => onFocusedThreadChange(null)}>
            ← Back to discussions
          </button>
          {detailLoading ? (
            <div className="community-panel-state">Loading discussion…</div>
          ) : detailError ? (
            <div className="community-panel-error" role="alert">{detailError}</div>
          ) : thread ? (
            <>
              <article className="room-thread-card">
                <div className="room-author-line">
                  <span className="community-generated-avatar">{thread.creator_name.slice(-2)}</span>
                  <strong>{thread.creator_name}</strong>
                  <time>{formatDate(thread.created_at)}</time>
                </div>
                <h3>{thread.title}</h3>
                {thread.description && <p>{thread.description}</p>}
              </article>
              <div className="room-replies">
                <h3>{replies.length} {replies.length === 1 ? "reply" : "replies"}</h3>
                {replies.map((reply) => (
                  <article className="room-reply" key={reply.id}>
                    <div className="room-author-line">
                      <span className="community-generated-avatar small">{reply.user_name.slice(-2)}</span>
                      <strong>{reply.user_name}</strong>
                      <time>{formatDate(reply.created_at)}</time>
                    </div>
                    <p>{reply.content}</p>
                  </article>
                ))}
                {!replies.length && <p className="community-side-state">No replies yet.</p>}
              </div>
              {thread.is_locked ? (
                <p className="community-side-state">This discussion is locked.</p>
              ) : (
                <form className="room-reply-form" onSubmit={(event) => void addReply(event)}>
                  <textarea value={replyText} onChange={(event) => setReplyText(event.target.value)} rows={3} maxLength={10000} placeholder="Write a thoughtful reply…" />
                  {replyError && <p className="community-panel-error" role="alert">{replyError}</p>}
                  <button type="submit" className="community-action-button" disabled={!replyText.trim() || replySending}>
                    {replySending ? "Sending…" : "Reply"}
                  </button>
                </form>
              )}
            </>
          ) : null}
        </div>
      ) : threadsLoading ? (
        <div className="community-panel-state">Loading discussions…</div>
      ) : threadsError ? (
        <div className="community-panel-error" role="alert">{threadsError}</div>
      ) : threads.length ? (
        <div className="room-thread-list">
          {threads.map((item) => (
            <button type="button" className="room-thread-row" key={item.id} onClick={() => onFocusedThreadChange(item.id)}>
              <span className="room-thread-icon"><Icon name="message" size={16} /></span>
              <span className="room-thread-copy">
                <strong>{item.title}</strong>
                <small>{item.creator_name} · {formatDate(item.created_at)}</small>
              </span>
              <span className="room-reply-count">{item.reply_count} replies</span>
              <Icon name="chevron" size={16} />
            </button>
          ))}
        </div>
      ) : (
        <div className="community-panel-state room-empty-state">
          <span className="community-placeholder-icon"><Icon name="message" size={20} /></span>
          <strong>No discussions in this category yet</strong>
          <span>Start a discussion to open the conversation.</span>
        </div>
      )}
    </section>
  );
}
