import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { API_URL } from "../../lib/api";

interface Category {
  category: string;
  label: string;
  thread_count: number;
}

export function ForumLanding() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    try {
      const response = await fetch(`${API_URL}/api/forums`);
      const data = await response.json();
      setCategories(data.categories || []);
      setLoading(false);
    } catch (error) {
      console.error("Failed to fetch categories:", error);
      // Set default categories if API fails
      setCategories([
        { category: "market_analysis", label: "Market Analysis", thread_count: 0 },
        { category: "trading_strategies", label: "Trading Strategies", thread_count: 0 },
        { category: "news_and_events", label: "News & Events", thread_count: 0 },
        { category: "tools_and_resources", label: "Tools & Resources", thread_count: 0 },
        { category: "general_discussion", label: "General Discussion", thread_count: 0 }
      ]);
      setLoading(false);
    }
  };

  if (loading) {
    return <div style={{ padding: "40px", textAlign: "center", color: "#999" }}>Loading forums...</div>;
  }

  const getCategoryIcon = (category: string): string => {
    const icons: Record<string, string> = {
      market_analysis: "📊",
      trading_strategies: "💡",
      news_and_events: "📰",
      tools_and_resources: "🛠️",
      general_discussion: "💬"
    };
    return icons[category] || "💬";
  };

  return (
    <div style={{ background: "#000", minHeight: "100vh" }}>
      {/* Header */}
      <div style={{ padding: "40px", background: "linear-gradient(135deg, #1a1a1a 0%, #0a0a0a 100%)", borderBottom: "2px solid #222" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <h1 style={{
            fontSize: "36px",
            fontWeight: "900",
            color: "#fff",
            marginBottom: "8px",
            letterSpacing: "-1px"
          }}>
            💬 DISCUSSION FORUMS
          </h1>
          <p style={{ fontSize: "14px", color: "#999", marginBottom: "0" }}>
            Connect with traders, share strategies, and solve trading challenges together
          </p>
        </div>
      </div>

      {/* Quick Stats */}
      <div style={{
        padding: "24px 40px",
        background: "#0a0a0a",
        borderBottom: "1px solid #222"
      }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto", display: "flex", gap: "32px", fontSize: "13px" }}>
          <div>
            <div style={{ color: "#d4a574", fontWeight: "700", fontSize: "20px", marginBottom: "4px" }}>
              {(categories || []).reduce((sum, c) => sum + c.thread_count, 0)}
            </div>
            <div style={{ color: "#666" }}>Active Discussions</div>
          </div>
          <div>
            <div style={{ color: "#4CAF50", fontWeight: "700", fontSize: "20px", marginBottom: "4px" }}>
              {(categories || []).length}
            </div>
            <div style={{ color: "#666" }}>Forum Categories</div>
          </div>
          <div style={{ marginLeft: "auto" }}>
            <button
              onClick={() => {
                const title = prompt("What's your question or topic?");
                if (title && title.trim()) {
                  const description = prompt("Add details (optional):");
                  alert(`✅ Thread "${title}" created!\n\nFeature: Thread would be posted to forums`);
                }
              }}
              style={{
                padding: "10px 24px",
                background: "linear-gradient(135deg, #d4a574 0%, #c89d5d 100%)",
                border: "none",
                borderRadius: "8px",
                color: "#000",
                fontSize: "13px",
                fontWeight: "700",
                cursor: "pointer",
                transition: "all 0.2s"
              }}
            >
              + Start New Discussion
            </button>
          </div>
        </div>
      </div>

      {/* Categories Grid */}
      <div style={{ padding: "40px", maxWidth: "1200px", margin: "0 auto" }}>
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: "20px"
        }}>
          {categories.map(category => (
            <button
              key={category.category}
              onClick={() => navigate(`/forums/${category.category}`)}
              style={{
                padding: "24px",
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
              {/* Icon & Title */}
              <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px" }}>
                <span style={{ fontSize: "28px" }}>{getCategoryIcon(category.category)}</span>
                <h3 style={{ fontSize: "16px", fontWeight: "700", color: "#fff", margin: "0" }}>
                  {category.label}
                </h3>
              </div>

              {/* Description */}
              <p style={{
                fontSize: "12px",
                color: "#666",
                margin: "0 0 16px 0",
                lineHeight: "1.4"
              }}>
                {getCategoryDescription(category.category)}
              </p>

              {/* Stats */}
              <div style={{
                display: "flex",
                justifyContent: "space-between",
                paddingTop: "12px",
                borderTop: "1px solid #222",
                fontSize: "12px"
              }}>
                <span style={{ color: "#999" }}>
                  <strong style={{ color: "#d4a574" }}>{category.thread_count}</strong> discussions
                </span>
                <span style={{ color: "#666" }}>→ View</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Getting Started Section */}
      <div style={{
        padding: "40px",
        background: "#0a0a0a",
        borderTop: "2px solid #222",
        marginTop: "40px"
      }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <h2 style={{
            fontSize: "24px",
            fontWeight: "700",
            color: "#fff",
            marginBottom: "24px",
            textAlign: "center"
          }}>
            ✨ Getting Started in the Forums
          </h2>

          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
            gap: "24px"
          }}>
            <div style={{
              padding: "20px",
              background: "#000",
              border: "1px solid #222",
              borderRadius: "8px"
            }}>
              <div style={{ fontSize: "24px", marginBottom: "12px" }}>💭</div>
              <h3 style={{ fontSize: "14px", fontWeight: "700", color: "#d4a574", marginBottom: "8px" }}>
                Start a Discussion
              </h3>
              <p style={{ fontSize: "12px", color: "#666", lineHeight: "1.6" }}>
                Create a new thread with your question, strategy, or market analysis. Be clear and provide context.
              </p>
            </div>

            <div style={{
              padding: "20px",
              background: "#000",
              border: "1px solid #222",
              borderRadius: "8px"
            }}>
              <div style={{ fontSize: "24px", marginBottom: "12px" }}>💬</div>
              <h3 style={{ fontSize: "14px", fontWeight: "700", color: "#4CAF50", marginBottom: "8px" }}>
                Share Your Ideas
              </h3>
              <p style={{ fontSize: "12px", color: "#666", lineHeight: "1.6" }}>
                Reply to threads with your insights, experiences, or solutions. Help other traders learn.
              </p>
            </div>

            <div style={{
              padding: "20px",
              background: "#000",
              border: "1px solid #222",
              borderRadius: "8px"
            }}>
              <div style={{ fontSize: "24px", marginBottom: "12px" }}>🤝</div>
              <h3 style={{ fontSize: "14px", fontWeight: "700", color: "#2196F3", marginBottom: "8px" }}>
                Mark Solutions
              </h3>
              <p style={{ fontSize: "12px", color: "#666", lineHeight: "1.6" }}>
                Mark helpful replies as solutions so others can find answers quickly and easily.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function getCategoryDescription(category: string): string {
  const descriptions: Record<string, string> = {
    market_analysis: "Share market analysis, chart setups, technical analysis, and trading patterns you've identified",
    trading_strategies: "Discuss trading strategies, entry/exit rules, risk management, and proven approaches",
    news_and_events: "Stay updated on market news, economic events, and their trading implications",
    tools_and_resources: "Share useful tools, indicators, educational resources, and trading software",
    general_discussion: "General trading discussion, questions, and community conversation"
  };
  return descriptions[category] || "Join the discussion";
}
