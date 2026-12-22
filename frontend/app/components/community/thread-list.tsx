import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

interface Thread {
  id: number;
  title: string;
  description?: string;
  category: string;
  created_by: number;
  creator_name: string;
  creator_avatar?: string;
  created_at: string;
  view_count: number;
  reply_count: number;
  last_reply_at?: string;
  is_pinned: boolean;
  is_locked: boolean;
}

export function ThreadList() {
  const { category } = useParams();
  const navigate = useNavigate();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState("recent");
  const [total, setTotal] = useState(0);

  useEffect(() => {
    // Clear threads when component mounts or category changes
    setThreads([]);
    setLoading(true);
    fetchThreads();
  }, [category, sort]);

  const fetchThreads = async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `${API_URL}/api/forums/${category}/threads?sort=${sort}&limit=20&offset=0`,
        {
          credentials: "include", // Ensure we send auth credentials
        }
      );
      const data = await response.json();
      setThreads(data.threads || []);
      setTotal(data.total || 0);
      setLoading(false);
    } catch (error) {
      console.error("Failed to fetch threads:", error);
      setThreads([]);
      setTotal(0);
      setLoading(false);
    }
  };

  if (loading) {
    return <div style={{ padding: "40px", textAlign: "center", color: "#999" }}>Loading discussions...</div>;
  }

  const getCategoryLabel = (cat: string): string => {
    const labels: Record<string, string> = {
      market_analysis: "📊 Market Analysis",
      trading_strategies: "💡 Trading Strategies",
      news_and_events: "📰 News & Events",
      tools_and_resources: "🛠️ Tools & Resources",
      general_discussion: "💬 General Discussion"
    };
    return labels[cat] || cat;
  };

  return (
    <div style={{ background: "#000", minHeight: "100vh" }}>
      {/* Header */}
      <div style={{ padding: "40px", background: "linear-gradient(135deg, #1a1a1a 0%, #0a0a0a 100%)", borderBottom: "2px solid #222" }}>
        <div style={{ maxWidth: "900px", margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "20px" }}>
          <div>
            <button
              onClick={() => navigate("/forums")}
              style={{
                background: "transparent",
                border: "none",
                color: "#999",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: "700",
                marginBottom: "12px"
              }}
            >
              ← Back to Forums
            </button>
            <h1 style={{
              fontSize: "32px",
              fontWeight: "900",
              color: "#fff",
              margin: "0",
              letterSpacing: "-1px"
            }}>
              {getCategoryLabel(category || "")}
            </h1>
          </div>
          <button
            onClick={() => navigate(`/forums/${category}/new`)}
            style={{
              padding: "12px 24px",
              background: "#d4a574",
              border: "none",
              borderRadius: "8px",
              color: "#000",
              fontSize: "13px",
              fontWeight: "700",
              cursor: "pointer"
            }}
          >
            + Start Discussion
          </button>
        </div>
      </div>

      {/* Filters */}
      <div style={{
        padding: "20px 40px",
        background: "#0a0a0a",
        borderBottom: "1px solid #222",
        display: "flex",
        gap: "12px"
      }}>
        <div style={{ maxWidth: "900px", margin: "0 auto", width: "100%", display: "flex", gap: "8px" }}>
          {["recent", "popular", "active"].map(s => (
            <button
              key={s}
              onClick={() => setSort(s)}
              style={{
                padding: "8px 16px",
                background: sort === s ? "#d4a574" : "#1a1a1a",
                border: sort === s ? "none" : "1px solid #333",
                borderRadius: "6px",
                color: sort === s ? "#000" : "#999",
                fontSize: "12px",
                fontWeight: "700",
                cursor: "pointer",
                transition: "all 0.2s",
                textTransform: "capitalize"
              }}
            >
              {s === "recent" ? "Most Recent" : s === "popular" ? "Most Replies" : "Most Active"}
            </button>
          ))}
          <div style={{ marginLeft: "auto", color: "#666", fontSize: "12px", fontWeight: "600" }}>
            {total} discussions
          </div>
        </div>
      </div>

      {/* Threads List */}
      <div style={{ padding: "40px", maxWidth: "900px", margin: "0 auto" }}>
        {threads.length === 0 ? (
          <div style={{
            textAlign: "center",
            padding: "60px 20px",
            color: "#666"
          }}>
            <p style={{ fontSize: "16px", marginBottom: "12px" }}>
              No discussions yet in this category
            </p>
            <button
              onClick={() => navigate(`/forums/${category}/new`)}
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
              Start the First Discussion
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {threads.map(thread => (
              <button
                key={thread.id}
                onClick={() => navigate(`/forums/thread/${thread.id}`)}
                style={{
                  padding: "20px",
                  background: "#0a0a0a",
                  border: "2px solid #222",
                  borderRadius: "12px",
                  textAlign: "left",
                  cursor: "pointer",
                  transition: "all 0.3s",
                  color: "inherit"
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "#d4a574";
                  e.currentTarget.style.backgroundColor = "#0f0f0f";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "#222";
                  e.currentTarget.style.backgroundColor = "#0a0a0a";
                }}
              >
                <div style={{ display: "flex", gap: "16px", alignItems: "flex-start" }}>
                  {/* Avatar */}
                  <div style={{
                    width: "40px",
                    height: "40px",
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #d4a574, #c89d5d)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "16px",
                    fontWeight: "700",
                    color: "#000",
                    flexShrink: 0
                  }}>
                    {thread.creator_avatar ? (
                      <img src={thread.creator_avatar} alt={thread.creator_name} style={{
                        width: "100%",
                        height: "100%",
                        borderRadius: "50%",
                        objectFit: "cover"
                      }} />
                    ) : (
                      thread.creator_name.charAt(0).toUpperCase()
                    )}
                  </div>

                  {/* Content */}
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
                      <h3 style={{ fontSize: "15px", fontWeight: "700", color: "#fff", margin: "0" }}>
                        {thread.title}
                      </h3>
                      {thread.is_pinned && <span style={{ fontSize: "12px", color: "#FF9800" }}>📌 Pinned</span>}
                      {thread.is_locked && <span style={{ fontSize: "12px", color: "#f44336" }}>🔒 Locked</span>}
                    </div>
                    <p style={{ fontSize: "12px", color: "#999", margin: "0 0 8px 0" }}>
                      by {thread.creator_name} • {new Date(thread.created_at).toLocaleDateString()}
                    </p>
                    {thread.description && (
                      <p style={{ fontSize: "13px", color: "#ccc", margin: "0", lineHeight: "1.4" }}>
                        {thread.description.substring(0, 120)}...
                      </p>
                    )}
                  </div>

                  {/* Stats */}
                  <div style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                    textAlign: "right",
                    fontSize: "12px",
                    flexShrink: 0,
                    minWidth: "80px"
                  }}>
                    <div>
                      <div style={{ color: "#d4a574", fontWeight: "700", fontSize: "16px" }}>
                        {thread.reply_count}
                      </div>
                      <div style={{ color: "#666", fontSize: "10px" }}>Replies</div>
                    </div>
                    <div>
                      <div style={{ color: "#2196F3", fontWeight: "700", fontSize: "16px" }}>
                        {thread.view_count}
                      </div>
                      <div style={{ color: "#666", fontSize: "10px" }}>Views</div>
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
