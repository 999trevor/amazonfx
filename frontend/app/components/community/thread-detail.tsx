import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";
import type { Account } from "../../types";

interface ThreadDetail {
  id: number;
  title: string;
  description?: string;
  category: string;
  created_by: number;
  creator_name: string;
  creator_avatar?: string;
  experience_level: string;
  created_at: string;
  updated_at: string;
  view_count: number;
  reply_count: number;
  last_reply_at?: string;
  is_pinned: boolean;
  is_locked: boolean;
  is_subscribed: boolean;
}

interface Reply {
  id: number;
  thread_id: number;
  user_id: number;
  user_name: string;
  user_avatar?: string;
  user_level: string;
  content: string;
  reply_to_id?: number;
  created_at: string;
  updated_at: string;
  is_solution: boolean;
  helpful_count: number;
}

export function ThreadDetail() {
  const { threadId } = useParams();
  const navigate = useNavigate();
  const [thread, setThread] = useState<ThreadDetail | null>(null);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<Account | null>(null);
  const [newReply, setNewReply] = useState("");
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [userHelpfulVotes, setUserHelpfulVotes] = useState<Set<number>>(new Set());

  useEffect(() => {
    fetchCurrentUser();
    fetchThreadDetail();
  }, [threadId]);

  const fetchCurrentUser = async () => {
    try {
      const response = await fetch(`${API_URL}/api/auth/me`, { credentials: "include" });
      if (response.ok) {
        const result = await response.json() as { user: Account };
        setCurrentUser(result.user);
      }
    } catch (error) {
      console.error("Failed to fetch current user:", error);
    }
  };

  const fetchThreadDetail = async () => {
    try {
      const response = await fetch(`${API_URL}/api/forums/threads/${threadId}`);
      const data = await response.json();
      setThread(data.thread);
      setReplies(data.replies);
      setIsSubscribed(data.thread.is_subscribed);
      setLoading(false);
    } catch (error) {
      console.error("Failed to fetch thread:", error);
      setLoading(false);
    }
  };

  const handleAddReply = async () => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      alert("Please login to reply");
      return;
    }

    if (!newReply.trim()) {
      alert("Reply cannot be empty");
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/forums/threads/${threadId}/replies`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ content: newReply.trim() })
      });

      if (response.ok) {
        setNewReply("");
        fetchThreadDetail();
      } else {
        alert("Failed to add reply");
      }
    } catch (error) {
      console.error("Failed to add reply:", error);
    }
  };

  const handleVoteHelpful = async (replyId: number, hasVoted: boolean) => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      alert("Please login to vote");
      return;
    }

    try {
      const method = hasVoted ? "DELETE" : "POST";
      await fetch(`${API_URL}/api/forums/replies/${replyId}/helpful`, {
        method,
        headers: { "Authorization": `Bearer ${token}` }
      });

      // Update local state
      if (hasVoted) {
        userHelpfulVotes.delete(replyId);
      } else {
        userHelpfulVotes.add(replyId);
      }
      setUserHelpfulVotes(new Set(userHelpfulVotes));
      fetchThreadDetail();
    } catch (error) {
      console.error("Failed to vote:", error);
    }
  };

  const handleMarkSolution = async (replyId: number) => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      alert("Please login");
      return;
    }

    try {
      await fetch(`${API_URL}/api/forums/replies/${replyId}/mark-solution`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }
      });
      fetchThreadDetail();
    } catch (error) {
      console.error("Failed to mark solution:", error);
    }
  };

  const handleSubscribe = async () => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      alert("Please login to subscribe");
      return;
    }

    try {
      const method = isSubscribed ? "DELETE" : "POST";
      await fetch(`${API_URL}/api/forums/threads/${threadId}/subscribe`, {
        method,
        headers: { "Authorization": `Bearer ${token}` }
      });
      setIsSubscribed(!isSubscribed);
    } catch (error) {
      console.error("Failed to toggle subscription:", error);
    }
  };

  if (loading) {
    return <div style={{ padding: "40px", textAlign: "center", color: "#999" }}>Loading discussion...</div>;
  }

  if (!thread) {
    return <div style={{ padding: "40px", textAlign: "center", color: "#999" }}>Discussion not found</div>;
  }

  const isThreadOwner = currentUser?.id === thread.created_by;

  return (
    <div style={{ background: "#000", minHeight: "100vh" }}>
      {/* Header */}
      <div style={{ padding: "40px", borderBottom: "2px solid #222" }}>
        <div style={{ maxWidth: "800px", margin: "0 auto" }}>
          <button
            onClick={() => navigate(`/forums/${thread.category}`)}
            style={{
              background: "transparent",
              border: "none",
              color: "#999",
              cursor: "pointer",
              fontSize: "13px",
              fontWeight: "700",
              marginBottom: "16px"
            }}
          >
            ← Back to {thread.category.replace(/_/g, " ")}
          </button>

          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "20px" }}>
            <div style={{ flex: 1 }}>
              <h1 style={{
                fontSize: "28px",
                fontWeight: "900",
                color: "#fff",
                margin: "0 0 12px 0",
                lineHeight: "1.3"
              }}>
                {thread.title}
              </h1>
              <div style={{ display: "flex", alignItems: "center", gap: "16px", fontSize: "12px" }}>
                <div style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "50%",
                  background: "linear-gradient(135deg, #d4a574, #c89d5d)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "14px",
                  fontWeight: "700",
                  color: "#000"
                }}>
                  {thread.creator_name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div style={{ color: "#fff", fontWeight: "700", fontSize: "13px" }}>{thread.creator_name}</div>
                  <div style={{ color: "#999", fontSize: "11px" }}>
                    {thread.experience_level} • {new Date(thread.created_at).toLocaleDateString()}
                  </div>
                </div>
              </div>
            </div>

            <button
              onClick={handleSubscribe}
              style={{
                padding: "10px 20px",
                background: isSubscribed ? "#333" : "#d4a574",
                border: isSubscribed ? "1px solid #666" : "none",
                borderRadius: "8px",
                color: isSubscribed ? "#d4a574" : "#000",
                fontSize: "12px",
                fontWeight: "700",
                cursor: "pointer"
              }}
            >
              {isSubscribed ? "✓ Watching" : "+ Watch"}
            </button>
          </div>

          {thread.description && (
            <p style={{
              fontSize: "13px",
              color: "#ccc",
              marginTop: "16px",
              lineHeight: "1.6"
            }}>
              {thread.description}
            </p>
          )}

          <div style={{
            display: "flex",
            gap: "24px",
            marginTop: "16px",
            paddingTop: "16px",
            borderTop: "1px solid #222",
            fontSize: "12px"
          }}>
            <span>👁️ {thread.view_count} views</span>
            <span>💬 {thread.reply_count} replies</span>
            {thread.is_locked && <span style={{ color: "#f44336" }}>🔒 Locked</span>}
            {thread.is_pinned && <span style={{ color: "#FF9800" }}>📌 Pinned</span>}
          </div>
        </div>
      </div>

      {/* Replies */}
      <div style={{ padding: "40px", maxWidth: "800px", margin: "0 auto" }}>
        {replies.length === 0 ? (
          <div style={{ textAlign: "center", padding: "40px 0", color: "#666" }}>
            No replies yet. Start the conversation!
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "20px", marginBottom: "40px" }}>
            {replies.map(reply => (
              <div key={reply.id} style={{
                background: "#0a0a0a",
                border: reply.is_solution ? "2px solid #4CAF50" : "2px solid #222",
                borderRadius: "12px",
                padding: "20px",
                position: "relative"
              }}>
                {reply.is_solution && (
                  <div style={{
                    position: "absolute",
                    top: "-12px",
                    right: "20px",
                    background: "#4CAF50",
                    color: "#000",
                    padding: "4px 12px",
                    borderRadius: "12px",
                    fontSize: "11px",
                    fontWeight: "700"
                  }}>
                    ✓ SOLUTION
                  </div>
                )}

                {/* Author */}
                <div style={{ display: "flex", gap: "12px", marginBottom: "12px", alignItems: "center" }}>
                  <div style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #d4a574, #c89d5d)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "14px",
                    fontWeight: "700",
                    color: "#000"
                  }}>
                    {reply.user_name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ color: "#fff", fontWeight: "700", fontSize: "13px" }}>
                      {reply.user_name}
                    </div>
                    <div style={{ color: "#999", fontSize: "11px" }}>
                      {reply.user_level} • {new Date(reply.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>

                {/* Content */}
                <p style={{
                  fontSize: "13px",
                  color: "#ccc",
                  lineHeight: "1.6",
                  marginBottom: "16px",
                  whiteSpace: "pre-wrap"
                }}>
                  {reply.content}
                </p>

                {/* Actions */}
                <div style={{
                  display: "flex",
                  gap: "12px",
                  paddingTop: "12px",
                  borderTop: "1px solid #222",
                  fontSize: "12px"
                }}>
                  <button
                    onClick={() => handleVoteHelpful(reply.id, userHelpfulVotes.has(reply.id))}
                    style={{
                      background: userHelpfulVotes.has(reply.id) ? "#4CAF50" : "transparent",
                      border: userHelpfulVotes.has(reply.id) ? "none" : "1px solid #666",
                      borderRadius: "6px",
                      color: userHelpfulVotes.has(reply.id) ? "#000" : "#999",
                      padding: "6px 12px",
                      fontWeight: "700",
                      cursor: "pointer",
                      transition: "all 0.2s"
                    }}
                  >
                    👍 {reply.helpful_count}
                  </button>

                  {isThreadOwner && !reply.is_solution && (
                    <button
                      onClick={() => handleMarkSolution(reply.id)}
                      style={{
                        background: "transparent",
                        border: "1px solid #4CAF50",
                        borderRadius: "6px",
                        color: "#4CAF50",
                        padding: "6px 12px",
                        fontWeight: "700",
                        cursor: "pointer",
                        transition: "all 0.2s"
                      }}
                    >
                      ✓ Mark Solution
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add Reply Form */}
        {!thread.is_locked && (
          <div style={{
            background: "#0a0a0a",
            border: "2px solid #222",
            borderRadius: "12px",
            padding: "20px"
          }}>
            <h3 style={{
              fontSize: "14px",
              fontWeight: "700",
              color: "#d4a574",
              marginBottom: "16px"
            }}>
              Share Your Thoughts
            </h3>

            <textarea
              value={newReply}
              onChange={(e) => setNewReply(e.target.value)}
              placeholder="Type your reply here..."
              style={{
                width: "100%",
                minHeight: "100px",
                padding: "12px",
                background: "#1a1a1a",
                border: "1px solid #333",
                borderRadius: "8px",
                color: "#fff",
                fontSize: "13px",
                fontFamily: "inherit",
                resize: "vertical",
                marginBottom: "12px",
                outline: "none"
              }}
            />

            <button
              onClick={handleAddReply}
              style={{
                padding: "10px 24px",
                background: "#d4a574",
                border: "none",
                borderRadius: "8px",
                color: "#000",
                fontSize: "13px",
                fontWeight: "700",
                cursor: "pointer"
              }}
            >
              Post Reply
            </button>
          </div>
        )}

        {thread.is_locked && (
          <div style={{
            textAlign: "center",
            padding: "40px",
            background: "#1a1a1a",
            borderRadius: "12px",
            color: "#999",
            fontSize: "14px"
          }}>
            🔒 This discussion is locked. No new replies can be added.
          </div>
        )}
      </div>
    </div>
  );
}
