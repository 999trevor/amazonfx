import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";
import type { Account } from "../../types";

interface UserProfile {
  id: number;
  name: string;
  bio?: string;
  avatar_url?: string;
  trading_focus: string;
  experience_level: string;
  created_at: string;
  post_count: number;
  comment_count: number;
  reaction_count: number;
  follower_count: number;
  following_count: number;
  helpful_posts: number;
  last_active_at?: string;
  is_followed?: boolean;
}

interface UserPost {
  id: number;
  content: string;
  post_type: string;
  image_url?: string;
  created_at: string;
  user_name: string;
  avatar_url?: string;
  reaction_count: number;
  comment_count: number;
}

interface UserInsights {
  total_engagement: number;
  contribution_score: number;
  most_used_post_type: string;
  average_reactions: number;
  helpful_ratio: number;
}

export function UserProfile() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [posts, setPosts] = useState<UserPost[]>([]);
  const [insights, setInsights] = useState<UserInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [activeTab, setActiveTab] = useState("posts");
  const [currentUser, setCurrentUser] = useState<Account | null>(null);

  useEffect(() => {
    fetchCurrentUser();
    fetchUserProfile();
    fetchUserPosts();
    fetchUserInsights();
  }, [userId]);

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

  const fetchUserProfile = async () => {
    try {
      const response = await fetch(`${API_URL}/api/users/${userId}/profile`);
      const data = await response.json();
      setUser(data.user);
      setIsFollowing(data.user.is_followed);
      setLoading(false);
    } catch (error) {
      console.error("Failed to fetch user profile:", error);
      setLoading(false);
    }
  };

  const fetchUserPosts = async () => {
    try {
      const response = await fetch(`${API_URL}/api/users/${userId}/posts?limit=20`);
      const data = await response.json();
      setPosts(data.posts);
    } catch (error) {
      console.error("Failed to fetch user posts:", error);
    }
  };

  const fetchUserInsights = async () => {
    try {
      const response = await fetch(`${API_URL}/api/users/${userId}/insights`, { credentials: "include" });
      if (!response.ok) {
        setInsights(null);
        return;
      }
      const data = await response.json();
      setInsights(data.insights);
    } catch (error) {
      console.error("Failed to fetch user insights:", error);
    }
  };

  const handleFollow = async () => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      alert("Please login to follow users");
      return;
    }

    try {
      if (isFollowing) {
        await fetch(`${API_URL}/api/users/${userId}/follow`, {
          method: "DELETE",
          headers: { "Authorization": `Bearer ${token}` }
        });
      } else {
        await fetch(`${API_URL}/api/users/${userId}/follow`, {
          method: "POST",
          headers: { "Authorization": `Bearer ${token}` }
        });
      }
      setIsFollowing(!isFollowing);
    } catch (error) {
      console.error("Failed to follow/unfollow user:", error);
    }
  };

  if (loading) {
    return <div style={{ padding: "40px", textAlign: "center", color: "#999" }}>Loading profile...</div>;
  }

  if (!user) {
    return <div style={{ padding: "40px", textAlign: "center", color: "#999" }}>User not found</div>;
  }

  const isOwnProfile = currentUser?.id === user.id;
  const canViewInsights = isOwnProfile || currentUser?.role === "admin";

  return (
    <div style={{ background: "#000", minHeight: "100vh" }}>
      {/* Back Button */}
      <div style={{ padding: "20px 40px" }}>
        <button
          onClick={() => navigate(-1)}
          style={{
            background: "transparent",
            border: "none",
            color: "#d4a574",
            cursor: "pointer",
            fontSize: "14px",
            fontWeight: "700",
            display: "flex",
            alignItems: "center",
            gap: "6px"
          }}
        >
          ← Back
        </button>
      </div>

      {/* Header */}
      <div style={{ padding: "40px", maxWidth: "900px", margin: "0 auto" }}>
        <div style={{
          background: "#0a0a0a",
          border: "2px solid #222",
          borderRadius: "12px",
          padding: "40px",
          marginBottom: "32px"
        }}>
          {/* Profile Top */}
          <div style={{ display: "flex", gap: "24px", marginBottom: "32px", alignItems: "flex-start" }}>
            {/* Avatar */}
            <div style={{
              width: "120px",
              height: "120px",
              borderRadius: "50%",
              background: "linear-gradient(135deg, #d4a574, #c89d5d)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "48px",
              fontWeight: "800",
              color: "#000",
              flexShrink: 0
            }}>
              {user.avatar_url ? (
                <img src={user.avatar_url} alt={user.name} style={{
                  width: "100%",
                  height: "100%",
                  borderRadius: "50%",
                  objectFit: "cover"
                }} />
              ) : (
                user.name.charAt(0).toUpperCase()
              )}
            </div>

            {/* Profile Info */}
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "16px" }}>
                <h1 style={{ fontSize: "32px", fontWeight: "900", color: "#fff", margin: 0 }}>
                  {user.name}
                </h1>
                <span style={{
                  padding: "4px 12px",
                  background: "#d4a574" + "20",
                  border: "1px solid #d4a574",
                  borderRadius: "12px",
                  fontSize: "11px",
                  color: "#d4a574",
                  fontWeight: "700"
                }}>
                  {user.experience_level.toUpperCase()}
                </span>
              </div>

              {user.bio && (
                <p style={{ fontSize: "14px", color: "#ccc", marginBottom: "16px", lineHeight: "1.5" }}>
                  {user.bio}
                </p>
              )}

              <div style={{ display: "flex", gap: "24px", marginBottom: "16px", fontSize: "12px" }}>
                <div>
                  <div style={{ color: "#d4a574", fontWeight: "700", fontSize: "16px" }}>
                    {user.trading_focus}
                  </div>
                  <div style={{ color: "#666", fontSize: "11px" }}>Trading Focus</div>
                </div>
                <div>
                  <div style={{ color: "#d4a574", fontWeight: "700", fontSize: "16px" }}>
                    {new Date(user.created_at).toLocaleDateString()}
                  </div>
                  <div style={{ color: "#666", fontSize: "11px" }}>Joined</div>
                </div>
              </div>

              {!isOwnProfile && (
                <button
                  onClick={handleFollow}
                  style={{
                    padding: "10px 24px",
                    background: isFollowing ? "#333" : "#d4a574",
                    border: isFollowing ? "1px solid #666" : "none",
                    borderRadius: "8px",
                    color: isFollowing ? "#d4a574" : "#000",
                    fontSize: "13px",
                    fontWeight: "700",
                    cursor: "pointer",
                    transition: "all 0.2s"
                  }}
                >
                  {isFollowing ? "✓ Following" : "+ Follow"}
                </button>
              )}
            </div>
          </div>

          {/* Stats */}
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: "16px",
            paddingTop: "32px",
            borderTop: "1px solid #222"
          }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "24px", fontWeight: "700", color: "#d4a574", marginBottom: "4px" }}>
                {user.post_count}
              </div>
              <div style={{ fontSize: "11px", color: "#666", fontWeight: "600" }}>Posts</div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "24px", fontWeight: "700", color: "#4CAF50", marginBottom: "4px" }}>
                {user.comment_count}
              </div>
              <div style={{ fontSize: "11px", color: "#666", fontWeight: "600" }}>Comments</div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "24px", fontWeight: "700", color: "#2196F3", marginBottom: "4px" }}>
                {user.follower_count}
              </div>
              <div style={{ fontSize: "11px", color: "#666", fontWeight: "600" }}>Followers</div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "24px", fontWeight: "700", color: "#FF9800", marginBottom: "4px" }}>
                {user.following_count}
              </div>
              <div style={{ fontSize: "11px", color: "#666", fontWeight: "600" }}>Following</div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "24px", fontWeight: "700", color: "#9C27B0", marginBottom: "4px" }}>
                {user.helpful_posts}
              </div>
              <div style={{ fontSize: "11px", color: "#666", fontWeight: "600" }}>Helpful Posts</div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div style={{
          display: "flex",
          gap: "0",
          marginBottom: "32px",
          borderBottom: "2px solid #222"
        }}>
          <button
            onClick={() => setActiveTab("posts")}
            style={{
              padding: "12px 24px",
              background: activeTab === "posts" ? "#d4a574" : "transparent",
              border: "none",
              color: activeTab === "posts" ? "#000" : "#999",
              fontSize: "13px",
              fontWeight: "700",
              cursor: "pointer",
              borderBottom: activeTab === "posts" ? "3px solid #d4a574" : "none"
            }}
          >
            Posts ({user.post_count})
          </button>
          {canViewInsights && (
            <button
              onClick={() => setActiveTab("insights")}
              style={{
                padding: "12px 24px",
                background: activeTab === "insights" ? "#d4a574" : "transparent",
                border: "none",
                color: activeTab === "insights" ? "#000" : "#999",
                fontSize: "13px",
                fontWeight: "700",
                cursor: "pointer",
                borderBottom: activeTab === "insights" ? "3px solid #d4a574" : "none"
              }}
            >
              Insights
            </button>
          )}
        </div>

        {/* Content */}
        {activeTab === "posts" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            {posts.length === 0 ? (
              <div style={{ textAlign: "center", color: "#666", padding: "40px" }}>
                No posts yet
              </div>
            ) : (
              posts.map(post => (
                <div key={post.id} style={{
                  background: "#0a0a0a",
                  border: "2px solid #222",
                  borderRadius: "12px",
                  padding: "24px"
                }}>
                  <div style={{ marginBottom: "16px" }}>
                    <div style={{
                      display: "inline-block",
                      padding: "4px 12px",
                      background: "#d4a574" + "20",
                      border: "1px solid #d4a574",
                      borderRadius: "12px",
                      fontSize: "11px",
                      color: "#d4a574",
                      fontWeight: "700",
                      marginBottom: "8px"
                    }}>
                      {post.post_type.toUpperCase()}
                    </div>
                  </div>
                  <p style={{ color: "#fff", fontSize: "14px", lineHeight: "1.6", marginBottom: "12px" }}>
                    {post.content}
                  </p>
                  <div style={{ display: "flex", gap: "16px", fontSize: "12px", color: "#666" }}>
                    <span>👍 {post.reaction_count}</span>
                    <span>💬 {post.comment_count}</span>
                    <span>{new Date(post.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {canViewInsights && activeTab === "insights" && insights && (
          <div style={{
            background: "#0a0a0a",
            border: "2px solid #222",
            borderRadius: "12px",
            padding: "40px"
          }}>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: "24px"
            }}>
              <div>
                <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px", fontWeight: "600" }}>
                  ENGAGEMENT SCORE
                </div>
                <div style={{ fontSize: "32px", fontWeight: "900", color: "#d4a574", marginBottom: "4px" }}>
                  {insights.total_engagement}
                </div>
                <div style={{ fontSize: "11px", color: "#999" }}>
                  Posts + Comments + Reactions
                </div>
              </div>

              <div>
                <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px", fontWeight: "600" }}>
                  CONTRIBUTION
                </div>
                <div style={{ fontSize: "32px", fontWeight: "900", color: "#4CAF50", marginBottom: "4px" }}>
                  {insights.contribution_score}
                </div>
                <div style={{ fontSize: "11px", color: "#999" }}>
                  Weighted score
                </div>
              </div>

              <div>
                <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px", fontWeight: "600" }}>
                  AVG REACTIONS
                </div>
                <div style={{ fontSize: "32px", fontWeight: "900", color: "#2196F3", marginBottom: "4px" }}>
                  {insights.average_reactions}
                </div>
                <div style={{ fontSize: "11px", color: "#999" }}>
                  Per post
                </div>
              </div>

              <div>
                <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px", fontWeight: "600" }}>
                  HELPFUL RATIO
                </div>
                <div style={{ fontSize: "32px", fontWeight: "900", color: "#FF9800", marginBottom: "4px" }}>
                  {insights.helpful_ratio}%
                </div>
                <div style={{ fontSize: "11px", color: "#999" }}>
                  Helpful posts
                </div>
              </div>

              <div>
                <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px", fontWeight: "600" }}>
                  TOP POST TYPE
                </div>
                <div style={{ fontSize: "32px", fontWeight: "900", color: "#9C27B0", marginBottom: "4px" }}>
                  {insights.most_used_post_type?.charAt(0).toUpperCase() + insights.most_used_post_type?.slice(1)}
                </div>
                <div style={{ fontSize: "11px", color: "#999" }}>
                  Most frequent
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
