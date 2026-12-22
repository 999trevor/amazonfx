import React, { useState, useEffect, useRef } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

interface Thread {
  id: number;
  title: string;
  description: string;
  category: string;
  created_by: number;
  creator_name: string;
  creator_avatar?: string;
  created_at: string;
  view_count: number;
  reply_count: number;
  is_pinned: boolean;
}

interface Reply {
  id: number;
  thread_id: number;
  user_id: number;
  user_name: string;
  content: string;
  created_at: string;
  helpful_count: number;
  is_solution: boolean;
}

const CATEGORIES = [
  { id: "market_analysis", label: "📊 Market Analysis", icon: "📊" },
  { id: "trading_strategies", label: "💡 Trading Strategies", icon: "💡" },
  { id: "news_and_events", label: "📰 News & Events", icon: "📰" },
  { id: "tools_and_resources", label: "🛠️ Tools & Resources", icon: "🛠️" },
  { id: "general_discussion", label: "💬 General Discussion", icon: "💬" },
];

export function ForumComplete() {
  const [view, setView] = useState<"list" | "thread" | "create">("list");
  const [selectedCategory, setSelectedCategory] = useState("market_analysis");
  const [threads, setThreads] = useState<Thread[]>([]);
  const [selectedThread, setSelectedThread] = useState<Thread | null>(null);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [loading, setLoading] = useState(false);
  const threadIdRef = useRef<number | null>(null);

  // Create thread form
  const [newThreadTitle, setNewThreadTitle] = useState("");
  const [newThreadDesc, setNewThreadDesc] = useState("");

  // Reply form
  const [newReplyContent, setNewReplyContent] = useState("");

  // Load threads
  useEffect(() => {
    if (view === "list") {
      loadThreads();
    }
  }, [view, selectedCategory]);

  // Load replies - use threadId instead of full thread object
  useEffect(() => {
    if (view === "thread" && threadIdRef.current) {
      loadReplies();
    }
  }, [view, threadIdRef.current]);

  async function loadThreads() {
    setLoading(true);
    setThreads([]); // Clear threads immediately when loading
    try {
      const res = await fetch(`${API_URL}/api/forums/${selectedCategory}/threads?limit=20`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setThreads(data.threads || []);
      } else {
        console.error("Failed to load threads:", await res.text());
        setThreads([]);
      }
    } catch (error) {
      console.error("Error loading threads:", error);
      setThreads([]);
    }
    setLoading(false);
  }

  async function loadReplies() {
    if (!threadIdRef.current) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/forums/threads/${threadIdRef.current}`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setReplies(data.replies || []);
        // Update thread UI without triggering re-fetch
        if (data.thread && selectedThread) {
          // Only update if view count or reply count changed
          if (data.thread.view_count !== selectedThread.view_count) {
            setSelectedThread(prev => prev ? { ...prev, view_count: data.thread.view_count } : null);
          }
        }
      }
    } catch (error) {
      console.error("Error loading replies:", error);
    }
    setLoading(false);
  }

  async function createThread() {
    if (!newThreadTitle.trim()) {
      alert("Please enter a thread title");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/forums/${selectedCategory}/threads`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          title: newThreadTitle,
          description: newThreadDesc || undefined,
        }),
      });

      if (res.ok) {
        setNewThreadTitle("");
        setNewThreadDesc("");
        setView("list");
        loadThreads();
        alert("✅ Thread created successfully!");
      } else {
        const err = await res.json();
        alert("❌ Failed to create thread: " + (err.error || res.statusText));
      }
    } catch (error) {
      console.error("Error creating thread:", error);
      alert("Error creating thread: " + (error instanceof Error ? error.message : "Unknown error"));
    }
    setLoading(false);
  }

  async function createReply() {
    if (!newReplyContent.trim() || !selectedThread) {
      alert("Please enter a reply");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/forums/threads/${selectedThread.id}/replies`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ content: newReplyContent }),
      });

      if (res.ok) {
        setNewReplyContent("");
        loadReplies();
        alert("✅ Reply posted!");
      } else {
        const err = await res.json();
        alert("❌ Failed to post reply: " + (err.error || res.statusText));
      }
    } catch (error) {
      console.error("Error creating reply:", error);
      alert("Error: " + (error instanceof Error ? error.message : "Unknown error"));
    }
    setLoading(false);
  }

  async function markAsHelpful(replyId: number) {
    try {
      const res = await fetch(`${API_URL}/api/forums/replies/${replyId}/helpful`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json"
        },
        credentials: "include",
      });

      if (res.ok) {
        loadReplies();
      } else {
        alert("Failed to mark as helpful");
      }
    } catch (error) {
      console.error("Error marking as helpful:", error);
    }
  }

  const getCategoryLabel = (catId: string) => {
    return CATEGORIES.find((c) => c.id === catId)?.label || catId;
  };

  // ========== RENDER: THREAD LIST VIEW ==========
  if (view === "list") {
    return (
      <div className="space-y-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-lg p-8 text-white">
          <h2 className="text-3xl font-bold mb-2">💬 Forum Discussions</h2>
          <p className="text-blue-100">Share ideas, ask questions, and learn from the community</p>
        </div>

        {/* Category Tabs */}
        <div className="flex gap-2 overflow-x-auto pb-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-4 py-2 rounded-lg whitespace-nowrap font-semibold transition ${
                selectedCategory === cat.id
                  ? "bg-blue-600 text-white"
                  : "bg-gray-200 text-gray-800 hover:bg-gray-300"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Create Thread Button */}
        <button
          onClick={() => setView("create")}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-lg font-bold transition"
        >
          ✍️ Start New Thread
        </button>

        {/* Threads List */}
        <div className="space-y-3">
          {loading ? (
            <div className="text-center py-8 text-gray-500">Loading threads...</div>
          ) : threads.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No threads yet. Be the first to start a discussion!
            </div>
          ) : (
            threads.map((thread) => (
              <button
                key={thread.id}
                onClick={() => {
                  threadIdRef.current = thread.id;
                  setSelectedThread(thread);
                  setView("thread");
                }}
                className="w-full bg-white rounded-lg p-4 hover:shadow-lg transition text-left border border-gray-200"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      {thread.is_pinned && <span className="text-red-500">📌</span>}
                      <h3 className="font-bold text-lg text-gray-900">{thread.title}</h3>
                    </div>
                    <p className="text-gray-600 text-sm mb-3 line-clamp-2">{thread.description}</p>
                    <div className="flex items-center gap-4 text-xs text-gray-500">
                      <span>👤 {thread.creator_name}</span>
                      <span>🕐 {new Date(thread.created_at).toLocaleDateString()}</span>
                      <span>👁️ {thread.view_count} views</span>
                      <span>💬 {thread.reply_count} replies</span>
                    </div>
                  </div>
                  <div className="ml-4 bg-blue-100 text-blue-700 px-3 py-2 rounded font-bold">
                    {thread.reply_count}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    );
  }

  // ========== RENDER: THREAD DETAIL VIEW ==========
  if (view === "thread" && selectedThread) {
    return (
      <div className="space-y-6">
        {/* Back Button */}
        <button
          onClick={() => setView("list")}
          className="text-blue-600 hover:text-blue-700 font-semibold"
        >
          ← Back to Threads
        </button>

        {/* Thread Header */}
        <div className="bg-white rounded-lg p-6 border border-gray-200">
          <div className="flex items-start justify-between mb-4">
            <div className="flex-1">
              <h1 className="text-3xl font-bold text-gray-900 mb-2">{selectedThread.title}</h1>
              <div className="flex items-center gap-4 text-sm text-gray-600">
                <span>👤 {selectedThread.creator_name}</span>
                <span>📅 {new Date(selectedThread.created_at).toLocaleDateString()}</span>
                <span>👁️ {selectedThread.view_count} views</span>
              </div>
            </div>
            <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-sm font-bold">
              {getCategoryLabel(selectedThread.category)}
            </span>
          </div>
          {selectedThread.description && (
            <p className="text-gray-700 mt-4">{selectedThread.description}</p>
          )}
        </div>

        {/* Replies */}
        <div className="space-y-4">
          <h2 className="text-2xl font-bold text-gray-900">
            💬 Replies ({replies.length})
          </h2>

          {loading ? (
            <div className="text-center py-8 text-gray-500">Loading replies...</div>
          ) : replies.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No replies yet. Be the first to respond!
            </div>
          ) : (
            replies.map((reply) => (
              <div key={reply.id} className="bg-white rounded-lg p-4 border border-gray-200">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-10 bg-blue-200 rounded-full flex items-center justify-center font-bold">
                      {reply.user_name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-bold text-gray-900">{reply.user_name}</p>
                      <p className="text-xs text-gray-500">
                        {new Date(reply.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  {reply.is_solution && (
                    <span className="bg-green-100 text-green-700 px-2 py-1 rounded text-xs font-bold">
                      ✅ Solution
                    </span>
                  )}
                </div>
                <p className="text-gray-700 mb-3">{reply.content}</p>
                <button
                  onClick={() => markAsHelpful(reply.id)}
                  className="text-sm text-blue-600 hover:text-blue-700 font-semibold"
                >
                  👍 Helpful ({reply.helpful_count})
                </button>
              </div>
            ))
          )}
        </div>

        {/* Reply Form */}
        <div className="bg-white rounded-lg p-6 border border-gray-200">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Write a Reply</h3>
          <textarea
            value={newReplyContent}
            onChange={(e) => setNewReplyContent(e.target.value)}
            placeholder="Share your thoughts, experience, or solution..."
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4"
            rows={4}
          />
          <button
            onClick={createReply}
            disabled={loading || !newReplyContent.trim()}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white py-2 rounded-lg font-bold transition"
          >
            {loading ? "Posting..." : "Post Reply"}
          </button>
        </div>
      </div>
    );
  }

  // ========== RENDER: CREATE THREAD VIEW ==========
  if (view === "create") {
    return (
      <div className="space-y-6 max-w-2xl">
        {/* Back Button */}
        <button
          onClick={() => setView("list")}
          className="text-blue-600 hover:text-blue-700 font-semibold"
        >
          ← Back to Threads
        </button>

        {/* Create Form */}
        <div className="bg-white rounded-lg p-6 border border-gray-200">
          <h1 className="text-3xl font-bold text-gray-900 mb-6">✍️ Start a New Thread</h1>

          {/* Category Selection */}
          <div className="mb-6">
            <label className="block text-sm font-bold text-gray-700 mb-2">Category</label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          {/* Title */}
          <div className="mb-6">
            <label className="block text-sm font-bold text-gray-700 mb-2">
              Thread Title *
            </label>
            <input
              type="text"
              value={newThreadTitle}
              onChange={(e) => setNewThreadTitle(e.target.value)}
              placeholder="What's your question or topic?"
              maxLength={255}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-xs text-gray-500 mt-1">{newThreadTitle.length}/255</p>
          </div>

          {/* Description */}
          <div className="mb-6">
            <label className="block text-sm font-bold text-gray-700 mb-2">
              Description (optional)
            </label>
            <textarea
              value={newThreadDesc}
              onChange={(e) => setNewThreadDesc(e.target.value)}
              placeholder="Provide details, context, charts, what you've tried, etc."
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={6}
            />
          </div>

          {/* Tips */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
            <p className="font-bold text-blue-900 mb-2">💡 Tips for a Great Thread:</p>
            <ul className="text-sm text-blue-800 space-y-1">
              <li>✓ Be clear and specific in your title</li>
              <li>✓ Include relevant details and context</li>
              <li>✓ Add charts or data if applicable</li>
              <li>✓ Explain what you've already tried</li>
              <li>✓ Be respectful and constructive</li>
            </ul>
          </div>

          {/* Buttons */}
          <div className="flex gap-3">
            <button
              onClick={createThread}
              disabled={loading || !newThreadTitle.trim()}
              className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white py-3 rounded-lg font-bold transition"
            >
              {loading ? "Creating..." : "✍️ Create Thread"}
            </button>
            <button
              onClick={() => setView("list")}
              className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 py-3 rounded-lg font-bold transition"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
