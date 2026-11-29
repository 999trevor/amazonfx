import { useNavigate } from "react-router";
import { FollowButton } from "./follow-button";

interface UserCardProps {
  id: number;
  name: string;
  avatar_url?: string;
  bio?: string;
  trading_focus: string;
  experience_level: string;
  follower_count: number;
  post_count?: number;
  is_followed?: boolean;
  onFollowChange?: (isFollowing: boolean) => void;
}

export function UserCard({
  id,
  name,
  avatar_url,
  bio,
  trading_focus,
  experience_level,
  follower_count,
  post_count = 0,
  is_followed = false,
  onFollowChange
}: UserCardProps) {
  const navigate = useNavigate();

  return (
    <div style={{
      background: "#0a0a0a",
      border: "2px solid #222",
      borderRadius: "12px",
      padding: "20px",
      transition: "all 0.3s",
      cursor: "pointer"
    }}
    onMouseEnter={(e) => {
      const el = e.currentTarget;
      el.style.borderColor = "#d4a574";
      el.style.backgroundColor = "#0f0f0f";
    }}
    onMouseLeave={(e) => {
      const el = e.currentTarget;
      el.style.borderColor = "#222";
      el.style.backgroundColor = "#0a0a0a";
    }}>
      {/* Header */}
      <div style={{
        display: "flex",
        gap: "12px",
        marginBottom: "16px",
        alignItems: "flex-start"
      }}>
        {/* Avatar */}
        <button
          onClick={() => navigate(`/community/user/${id}`)}
          style={{
            width: "48px",
            height: "48px",
            borderRadius: "50%",
            background: "linear-gradient(135deg, #d4a574, #c89d5d)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "20px",
            fontWeight: "700",
            color: "#000",
            border: "none",
            cursor: "pointer",
            flexShrink: 0
          }}
        >
          {avatar_url ? (
            <img src={avatar_url} alt={name} style={{
              width: "100%",
              height: "100%",
              borderRadius: "50%",
              objectFit: "cover"
            }} />
          ) : (
            name.charAt(0).toUpperCase()
          )}
        </button>

        {/* Name & Level */}
        <div style={{ flex: 1 }}>
          <button
            onClick={() => navigate(`/community/user/${id}`)}
            style={{
              background: "transparent",
              border: "none",
              color: "#d4a574",
              fontSize: "14px",
              fontWeight: "700",
              cursor: "pointer",
              marginBottom: "4px"
            }}
          >
            {name}
          </button>
          <div style={{
            fontSize: "11px",
            color: "#666",
            fontWeight: "600"
          }}>
            {experience_level.charAt(0).toUpperCase() + experience_level.slice(1)}
          </div>
        </div>
      </div>

      {/* Bio */}
      {bio && (
        <p style={{
          fontSize: "12px",
          color: "#999",
          margin: "0 0 12px 0",
          lineHeight: "1.4"
        }}>
          {bio.length > 80 ? bio.substring(0, 80) + "..." : bio}
        </p>
      )}

      {/* Stats */}
      <div style={{
        display: "flex",
        gap: "12px",
        marginBottom: "16px",
        fontSize: "12px",
        paddingBottom: "12px",
        borderBottom: "1px solid #222"
      }}>
        <div>
          <div style={{ color: "#d4a574", fontWeight: "700", fontSize: "13px" }}>
            {follower_count}
          </div>
          <div style={{ color: "#666", fontSize: "10px" }}>Followers</div>
        </div>
        <div>
          <div style={{ color: "#4CAF50", fontWeight: "700", fontSize: "13px" }}>
            {post_count}
          </div>
          <div style={{ color: "#666", fontSize: "10px" }}>Posts</div>
        </div>
        <div>
          <div style={{ color: "#999", fontWeight: "700", fontSize: "13px" }}>
            {trading_focus.charAt(0).toUpperCase() + trading_focus.slice(1)}
          </div>
          <div style={{ color: "#666", fontSize: "10px" }}>Focus</div>
        </div>
      </div>

      {/* Follow Button */}
      <div style={{ display: "flex", gap: "8px" }}>
        <FollowButton
          userId={id}
          isFollowing={is_followed}
          onFollowChange={onFollowChange}
          size="small"
        />
        <button
          onClick={() => navigate(`/community/user/${id}`)}
          style={{
            flex: 1,
            padding: "6px 12px",
            background: "transparent",
            border: "1px solid #666",
            borderRadius: "8px",
            color: "#999",
            fontSize: "12px",
            fontWeight: "700",
            cursor: "pointer",
            transition: "all 0.2s"
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = "#d4a574";
            e.currentTarget.style.color = "#d4a574";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = "#666";
            e.currentTarget.style.color = "#999";
          }}
        >
          View Profile
        </button>
      </div>
    </div>
  );
}
