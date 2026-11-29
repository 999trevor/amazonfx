import { useState } from "react";
import { useParams, useNavigate } from "react-router";
import { API_URL } from "../../lib/api";

export function CreateThread() {
  const { category } = useParams();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const getCategoryLabel = (cat?: string): string => {
    const labels: Record<string, string> = {
      market_analysis: "📊 Market Analysis",
      trading_strategies: "💡 Trading Strategies",
      news_and_events: "📰 News & Events",
      tools_and_resources: "🛠️ Tools & Resources",
      general_discussion: "💬 General Discussion"
    };
    return labels[cat || ""] || "Discussion";
  };

  const handleSubmit = async () => {
    setError("");

    if (!title.trim()) {
      setError("Title is required");
      return;
    }

    if (title.length > 255) {
      setError("Title must be 255 characters or less");
      return;
    }

    const token = localStorage.getItem("authToken");
    if (!token) {
      setError("Please login to create a discussion");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/api/forums/${category}/threads`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim() || null
          })
        }
      );

      if (response.ok) {
        const data = await response.json();
        navigate(`/forums/thread/${data.threadId}`);
      } else {
        const data = await response.json();
        setError(data.error || "Failed to create discussion");
      }
    } catch (error) {
      console.error("Failed to create thread:", error);
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ background: "#000", minHeight: "100vh" }}>
      {/* Header */}
      <div style={{ padding: "40px", borderBottom: "2px solid #222" }}>
        <div style={{ maxWidth: "700px", margin: "0 auto" }}>
          <button
            onClick={() => navigate(`/forums/${category}`)}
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
            ← Back
          </button>

          <h1 style={{
            fontSize: "32px",
            fontWeight: "900",
            color: "#fff",
            margin: "0 0 8px 0",
            letterSpacing: "-1px"
          }}>
            Start a Discussion
          </h1>
          <p style={{ fontSize: "13px", color: "#999", margin: "0" }}>
            in {getCategoryLabel(category)}
          </p>
        </div>
      </div>

      {/* Form */}
      <div style={{ padding: "40px", maxWidth: "700px", margin: "0 auto" }}>
        {/* Guidelines */}
        <div style={{
          background: "#0a0a0a",
          border: "1px solid #222",
          borderRadius: "12px",
          padding: "16px",
          marginBottom: "32px",
          fontSize: "12px"
        }}>
          <h3 style={{ fontSize: "13px", fontWeight: "700", color: "#d4a574", marginBottom: "8px", margin: "0 0 8px 0" }}>
            💡 Tips for Great Discussions
          </h3>
          <ul style={{
            color: "#999",
            margin: "0",
            paddingLeft: "20px",
            lineHeight: "1.6"
          }}>
            <li>Be clear and specific in your title</li>
            <li>Provide context and background information</li>
            <li>Include charts or data when relevant</li>
            <li>Ask one main question or topic</li>
            <li>Be respectful and constructive</li>
          </ul>
        </div>

        {/* Error Message */}
        {error && (
          <div style={{
            background: "#fff1f0",
            border: "1px solid #f2d7d0",
            borderRadius: "8px",
            padding: "12px",
            marginBottom: "20px",
            color: "#a45f51",
            fontSize: "12px",
            fontWeight: "600"
          }}>
            ⚠️ {error}
          </div>
        )}

        {/* Title Input */}
        <div style={{ marginBottom: "24px" }}>
          <label style={{
            display: "block",
            fontSize: "12px",
            fontWeight: "700",
            color: "#d4a574",
            marginBottom: "8px"
          }}>
            Discussion Title *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What's your question or topic?"
            maxLength={255}
            style={{
              width: "100%",
              padding: "12px 16px",
              background: "#0a0a0a",
              border: "2px solid #222",
              borderRadius: "8px",
              color: "#fff",
              fontSize: "13px",
              outline: "none",
              transition: "all 0.2s",
              boxSizing: "border-box"
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = "#d4a574";
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = "#222";
            }}
          />
          <div style={{
            fontSize: "11px",
            color: "#666",
            marginTop: "4px"
          }}>
            {title.length}/255 characters
          </div>
        </div>

        {/* Description Input */}
        <div style={{ marginBottom: "24px" }}>
          <label style={{
            display: "block",
            fontSize: "12px",
            fontWeight: "700",
            color: "#d4a574",
            marginBottom: "8px"
          }}>
            Description (Optional)
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Provide details, background, what you've tried, charts, etc."
            style={{
              width: "100%",
              minHeight: "180px",
              padding: "12px 16px",
              background: "#0a0a0a",
              border: "2px solid #222",
              borderRadius: "8px",
              color: "#fff",
              fontSize: "13px",
              fontFamily: "inherit",
              resize: "vertical",
              outline: "none",
              transition: "all 0.2s",
              boxSizing: "border-box"
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = "#d4a574";
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = "#222";
            }}
          />
          <div style={{
            fontSize: "11px",
            color: "#666",
            marginTop: "4px"
          }}>
            {description.length} characters (optional)
          </div>
        </div>

        {/* Category Info */}
        <div style={{
          background: "#0a0a0a",
          border: "1px solid #222",
          borderRadius: "8px",
          padding: "12px 16px",
          marginBottom: "24px",
          fontSize: "12px"
        }}>
          <div style={{ color: "#999", marginBottom: "4px" }}>
            <strong>Category:</strong> {getCategoryLabel(category)}
          </div>
          <div style={{ color: "#666", fontSize: "11px" }}>
            Your discussion will appear in this category
          </div>
        </div>

        {/* Buttons */}
        <div style={{ display: "flex", gap: "12px" }}>
          <button
            onClick={handleSubmit}
            disabled={loading || !title.trim()}
            style={{
              flex: 1,
              padding: "12px 24px",
              background: loading || !title.trim() ? "#666" : "#d4a574",
              border: "none",
              borderRadius: "8px",
              color: "#000",
              fontSize: "13px",
              fontWeight: "700",
              cursor: loading || !title.trim() ? "not-allowed" : "pointer",
              transition: "all 0.2s",
              opacity: loading || !title.trim() ? 0.6 : 1
            }}
          >
            {loading ? "Creating..." : "Start Discussion"}
          </button>
          <button
            onClick={() => navigate(`/forums/${category}`)}
            disabled={loading}
            style={{
              padding: "12px 24px",
              background: "transparent",
              border: "2px solid #333",
              borderRadius: "8px",
              color: "#999",
              fontSize: "13px",
              fontWeight: "700",
              cursor: loading ? "not-allowed" : "pointer",
              transition: "all 0.2s"
            }}
          >
            Cancel
          </button>
        </div>

        {/* Preview */}
        {(title || description) && (
          <div style={{
            marginTop: "40px",
            padding: "20px",
            background: "#0a0a0a",
            border: "1px solid #222",
            borderRadius: "12px"
          }}>
            <h3 style={{ fontSize: "12px", fontWeight: "700", color: "#d4a574", marginBottom: "12px", margin: "0 0 12px 0" }}>
              Preview
            </h3>
            <h4 style={{
              fontSize: "16px",
              fontWeight: "700",
              color: "#fff",
              margin: "0 0 8px 0",
              lineHeight: "1.3"
            }}>
              {title || "(Your discussion title will appear here)"}
            </h4>
            {description && (
              <p style={{
                fontSize: "12px",
                color: "#ccc",
                lineHeight: "1.5",
                margin: "0",
                whiteSpace: "pre-wrap"
              }}>
                {description}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
