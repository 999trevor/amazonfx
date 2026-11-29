import { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";
import { UserCard } from "./user-card";

interface SuggestedUser {
  id: number;
  name: string;
  avatar_url?: string;
  bio?: string;
  trading_focus: string;
  experience_level: string;
  follower_count: number;
  post_count: number;
}

export function DiscoverUsers() {
  const [suggestions, setSuggestions] = useState<SuggestedUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSuggestions();
  }, []);

  const fetchSuggestions = async () => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/users/suggestions/discover?limit=12`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      const data = await response.json();
      setSuggestions(data.suggestions);
    } catch (error) {
      console.error("Failed to fetch suggestions:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div style={{ padding: "40px", textAlign: "center", color: "#999" }}>Loading suggestions...</div>;
  }

  return (
    <div style={{ padding: "40px", background: "#000", minHeight: "100vh" }}>
      <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
        <h1 style={{
          fontSize: "32px",
          fontWeight: "900",
          color: "#fff",
          marginBottom: "8px",
          letterSpacing: "-1px"
        }}>
          🌟 DISCOVER TRADERS
        </h1>
        <p style={{ fontSize: "14px", color: "#999", marginBottom: "40px" }}>
          Find inspiring traders and expand your network
        </p>

        {suggestions.length === 0 ? (
          <div style={{
            textAlign: "center",
            padding: "60px 20px",
            color: "#666"
          }}>
            <p style={{ fontSize: "16px", marginBottom: "12px" }}>
              No suggestions available right now
            </p>
            <p style={{ fontSize: "13px", color: "#555" }}>
              Follow more users to get personalized recommendations
            </p>
          </div>
        ) : (
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
            gap: "20px"
          }}>
            {suggestions.map(user => (
              <UserCard
                key={user.id}
                id={user.id}
                name={user.name}
                avatar_url={user.avatar_url}
                bio={user.bio}
                trading_focus={user.trading_focus}
                experience_level={user.experience_level}
                follower_count={user.follower_count}
                post_count={user.post_count}
                onFollowChange={() => fetchSuggestions()}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
