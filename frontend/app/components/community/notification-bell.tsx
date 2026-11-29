import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { API_URL } from "../../lib/api";

interface NotificationBellProps {
  compact?: boolean;
}

export function NotificationBell({ compact = false }: NotificationBellProps) {
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);
  const [showDropdown, setShowDropdown] = useState(false);
  const [recentNotifications, setRecentNotifications] = useState<any[]>([]);

  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 30000); // Poll every 30 seconds
    return () => clearInterval(interval);
  }, []);

  const fetchUnreadCount = async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) return;

      const response = await fetch(`${API_URL}/api/notifications/unread`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      const data = await response.json();
      setUnreadCount(data.unread_count);
    } catch (error) {
      console.error("Failed to fetch unread count:", error);
    }
  };

  const fetchRecentNotifications = async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) return;

      const response = await fetch(`${API_URL}/api/notifications?limit=5`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      const data = await response.json();
      setRecentNotifications(data.notifications);
    } catch (error) {
      console.error("Failed to fetch notifications:", error);
    }
  };

  const handleBellClick = () => {
    if (!showDropdown) {
      fetchRecentNotifications();
    }
    setShowDropdown(!showDropdown);
  };

  const getNotificationIcon = (type: string): string => {
    const icons: Record<string, string> = {
      comment: "💬",
      reaction: "👍",
      follow: "👤",
      reply: "↩️",
      mention: "@",
      thread_reply: "🧵",
      solution: "✓",
      message: "💌"
    };
    return icons[type] || "🔔";
  };

  if (compact) {
    return (
      <button
        onClick={() => navigate("/notifications")}
        style={{
          position: "relative",
          background: "transparent",
          border: "none",
          fontSize: "20px",
          cursor: "pointer",
          transition: "transform 0.2s"
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = "scale(1.1)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = "scale(1)";
        }}
      >
        🔔
        {unreadCount > 0 && (
          <span style={{
            position: "absolute",
            top: "-8px",
            right: "-8px",
            background: "#d4a574",
            color: "#000",
            width: "20px",
            height: "20px",
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "11px",
            fontWeight: "700"
          }}>
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <div style={{ position: "relative" }}>
      <button
        onClick={handleBellClick}
        style={{
          position: "relative",
          background: "transparent",
          border: "none",
          padding: "8px 12px",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          gap: "8px",
          fontSize: "14px",
          fontWeight: "700",
          color: "#d4a574",
          transition: "all 0.2s"
        }}
      >
        🔔
        {unreadCount > 0 && (
          <span style={{
            background: "#d4a574",
            color: "#000",
            padding: "2px 6px",
            borderRadius: "4px",
            fontSize: "11px",
            fontWeight: "700"
          }}>
            {unreadCount}
          </span>
        )}
      </button>

      {showDropdown && (
        <div style={{
          position: "absolute",
          top: "100%",
          right: "0",
          marginTop: "8px",
          background: "#0a0a0a",
          border: "2px solid #222",
          borderRadius: "12px",
          minWidth: "300px",
          maxHeight: "400px",
          overflowY: "auto",
          boxShadow: "0 4px 12px rgba(0, 0, 0, 0.5)",
          zIndex: 1000
        }}>
          {/* Header */}
          <div style={{
            padding: "12px 16px",
            borderBottom: "1px solid #222",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center"
          }}>
            <h3 style={{ fontSize: "12px", fontWeight: "700", color: "#d4a574", margin: "0" }}>
              RECENT NOTIFICATIONS
            </h3>
            <button
              onClick={() => navigate("/notifications")}
              style={{
                background: "transparent",
                border: "none",
                color: "#999",
                cursor: "pointer",
                fontSize: "12px",
                fontWeight: "700"
              }}
            >
              See All →
            </button>
          </div>

          {/* Notifications List */}
          <div>
            {recentNotifications.length === 0 ? (
              <div style={{
                padding: "24px",
                textAlign: "center",
                color: "#666",
                fontSize: "12px"
              }}>
                No new notifications
              </div>
            ) : (
              recentNotifications.map(notif => (
                <button
                  key={notif.id}
                  onClick={() => {
                    navigate("/notifications");
                    setShowDropdown(false);
                  }}
                  style={{
                    width: "100%",
                    padding: "12px 16px",
                    background: "transparent",
                    border: "none",
                    borderBottom: "1px solid #222",
                    textAlign: "left",
                    cursor: "pointer",
                    transition: "background 0.2s",
                    opacity: notif.is_read ? 0.6 : 1
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "#1a1a1a";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "transparent";
                  }}
                >
                  <div style={{ display: "flex", gap: "8px", alignItems: "flex-start" }}>
                    <span style={{ fontSize: "14px", flexShrink: 0 }}>
                      {getNotificationIcon(notif.type)}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{
                        fontSize: "11px",
                        fontWeight: "600",
                        color: "#fff",
                        margin: "0 0 2px 0",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis"
                      }}>
                        {notif.title}
                      </p>
                      <p style={{
                        fontSize: "10px",
                        color: "#999",
                        margin: "0",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis"
                      }}>
                        {new Date(notif.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
