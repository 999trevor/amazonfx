import { useState } from "react";
import { API_URL } from "../../lib/api";

interface FollowButtonProps {
  userId: number;
  isFollowing: boolean;
  onFollowChange?: (isFollowing: boolean) => void;
  size?: "small" | "medium" | "large";
}

export function FollowButton({
  userId,
  isFollowing: initialIsFollowing,
  onFollowChange,
  size = "medium"
}: FollowButtonProps) {
  const [isFollowing, setIsFollowing] = useState(initialIsFollowing);
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      alert("Please login to follow users");
      return;
    }

    setLoading(true);

    try {
      const method = isFollowing ? "DELETE" : "POST";
      const response = await fetch(`${API_URL}/api/users/${userId}/follow`, {
        method,
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        }
      });

      if (response.ok) {
        const newFollowingState = !isFollowing;
        setIsFollowing(newFollowingState);
        onFollowChange?.(newFollowingState);
      } else {
        alert("Failed to update follow status");
      }
    } catch (error) {
      console.error("Failed to toggle follow:", error);
      alert("Error updating follow status");
    } finally {
      setLoading(false);
    }
  };

  const sizeStyles = {
    small: { padding: "6px 12px", fontSize: "12px" },
    medium: { padding: "10px 20px", fontSize: "13px" },
    large: { padding: "12px 32px", fontSize: "14px" }
  };

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      style={{
        ...sizeStyles[size],
        background: isFollowing ? "#333" : "#d4a574",
        border: isFollowing ? "1px solid #666" : "none",
        borderRadius: "8px",
        color: isFollowing ? "#d4a574" : "#000",
        fontWeight: "700",
        cursor: loading ? "not-allowed" : "pointer",
        transition: "all 0.2s",
        opacity: loading ? 0.6 : 1
      }}
    >
      {loading ? "..." : isFollowing ? "✓ Following" : "+ Follow"}
    </button>
  );
}
