import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { API_URL } from "../../lib/api";

interface Notification {
  id: number;
  user_id: number;
  actor_id?: number;
  actor_name?: string;
  actor_avatar?: string;
  type: string;
  related_id: number;
  related_type: string;
  title: string;
  message?: string;
  is_read: boolean;
  created_at: string;
  read_at?: string;
}

interface NotificationStats {
  unread_count: number;
  today_count: number;
  by_type: Array<{ type: string; count: number }>;
}

interface NotificationPreferences {
  notify_comments: boolean;
  notify_reactions: boolean;
  notify_follows: boolean;
  notify_thread_replies: boolean;
  notify_mentions: boolean;
  notify_solutions: boolean;
  notify_messages: boolean;
  notify_announcements: boolean;
  notify_signals: boolean;
  notify_support: boolean;
  email_digest: "realtime" | "daily" | "weekly" | "never";
}

const preferenceItems: Array<{ key: keyof Omit<NotificationPreferences, "email_digest">; label: string }> = [
  { key: "notify_comments", label: "Comments" },
  { key: "notify_reactions", label: "Reactions" },
  { key: "notify_follows", label: "Follows" },
  { key: "notify_thread_replies", label: "Thread Replies" },
  { key: "notify_mentions", label: "@ Mentions" },
  { key: "notify_solutions", label: "Solutions" },
  { key: "notify_messages", label: "Messages" },
  { key: "notify_announcements", label: "Platform announcements" },
  { key: "notify_signals", label: "New trade signals" },
  { key: "notify_support", label: "Support replies" },
];

export function NotificationCenter() {
  const navigate = useNavigate();
  const token = typeof window === "undefined" ? "" : window.localStorage.getItem("authToken") ?? "";
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [stats, setStats] = useState<NotificationStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState("all");
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [preferenceMessage, setPreferenceMessage] = useState("");
  const [error, setError] = useState("");

  const sessionFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const response = await fetch(input, { ...init, credentials: "include" });
    if (!response.ok) {
      const result = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(result.error ?? `Request failed (${response.status}).`);
    }
    return response;
  };

  useEffect(() => {
    setError("");
    fetchNotifications();
    fetchStats();
    fetchPreferences();
  }, [activeFilter]);

  const fetchNotifications = async () => {
    try {
      const unreadOnly = activeFilter === "unread" ? "true" : "false";
      const response = await sessionFetch(
        `${API_URL}/api/notifications?limit=50&unread_only=${unreadOnly}`,
        { headers: { "Authorization": `Bearer ${token}` } }
      );
      const data = await response.json();
      setNotifications(data.notifications);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load notifications.");
    }
  };

  const fetchStats = async () => {
    try {
      const response = await sessionFetch(`${API_URL}/api/notifications/stats`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      const data = await response.json();
      setStats(data);
      setLoading(false);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load notification statistics.");
      setLoading(false);
    }
  };

  const fetchPreferences = async () => {
    try {
      const response = await sessionFetch(`${API_URL}/api/notifications/preferences`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      const data = await response.json();
      setPreferences(data.preferences);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load notification preferences.");
    }
  };

  const handleMarkAsRead = async (notificationId: number) => {
    try {
      await sessionFetch(`${API_URL}/api/notifications/${notificationId}/read`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }
      });
      fetchNotifications();
      fetchStats();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not mark notification as read.");
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await sessionFetch(`${API_URL}/api/notifications/read-all`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }
      });
      fetchNotifications();
      fetchStats();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not mark notifications as read.");
    }
  };

  const savePreferences = async () => {
    if (!preferences) return;
    setPreferenceMessage("");
    try {
      const response = await sessionFetch(`${API_URL}/api/notifications/preferences`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferences),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save notification preferences.");
      setPreferenceMessage("Preferences saved.");
    } catch (error) {
      setPreferenceMessage(error instanceof Error ? error.message : "Could not save notification preferences.");
    }
  };

  const getNotificationIcon = (type: string): string => {
    const icons: Record<string, string> = {
      comment: "C",
      reaction: "R",
      follow: "F",
      reply: "R",
      mention: "@",
      thread_reply: "T",
      solution: "S",
      message: "M",
      announcement: "A",
      signal: "S",
      support: "S",
    };
    return icons[type] || "N";
  };

  const navigateToRelated = (notification: Notification) => {
    switch (notification.related_type) {
      case "post":
      case "thread":
      case "user":
        navigate("/community");
        break;
      case "signal":
        navigate("/dashboard?tab=Signals");
        break;
      default:
        break;
    }
  };

  if (loading) {
    return <div style={{ padding: "40px", textAlign: "center", color: "#999" }}>Loading notifications...</div>;
  }

  return (
    <div className="notification-center-page">
      {/* Header */}
      <div className="notification-center-header" style={{ padding: "40px", borderBottom: "2px solid #222" }}>
        <div style={{ maxWidth: "900px", margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h1 style={{
            fontSize: "32px",
            fontWeight: "900",
            color: "#fff",
            margin: "0",
            letterSpacing: "-1px"
          }}>
            Notifications
          </h1>
          {stats && stats.unread_count > 0 && (
            <button
              onClick={handleMarkAllAsRead}
              style={{
                padding: "8px 16px",
                background: "#d4a574",
                border: "none",
                borderRadius: "6px",
                color: "#000",
                fontSize: "12px",
                fontWeight: "700",
                cursor: "pointer"
              }}
            >
              Mark All as Read
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="notification-center-stats" style={{
          padding: "20px 40px",
          background: "#0a0a0a",
          borderBottom: "1px solid #222"
        }}>
          <div style={{ maxWidth: "900px", margin: "0 auto", display: "flex", gap: "32px", fontSize: "13px" }}>
            <div>
              <div style={{ color: "#d4a574", fontWeight: "700", fontSize: "20px", marginBottom: "4px" }}>
                {stats.unread_count}
              </div>
              <div style={{ color: "#666" }}>Unread</div>
            </div>
            <div>
              <div style={{ color: "#4CAF50", fontWeight: "700", fontSize: "20px", marginBottom: "4px" }}>
                {stats.today_count}
              </div>
              <div style={{ color: "#666" }}>Today</div>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="notification-center-filters" style={{
        padding: "20px 40px",
        background: "#0a0a0a",
        borderBottom: "1px solid #222",
        display: "flex",
        gap: "12px"
      }}>
        <div style={{ maxWidth: "900px", margin: "0 auto", width: "100%", display: "flex", gap: "8px" }}>
          {[
            { value: "all", label: "All", icon: "" },
            { value: "unread", label: "Unread", icon: "" },
            { value: "settings", label: "Settings", icon: "" }
          ].map(filter => (
            <button
              key={filter.value}
              onClick={() => setActiveFilter(filter.value)}
              style={{
                padding: "8px 16px",
                background: activeFilter === filter.value ? "#d4a574" : "#1a1a1a",
                border: activeFilter === filter.value ? "none" : "1px solid #333",
                borderRadius: "6px",
                color: activeFilter === filter.value ? "#000" : "#999",
                fontSize: "12px",
                fontWeight: "700",
                cursor: "pointer",
                transition: "all 0.2s"
              }}
            >
              {filter.icon} {filter.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="notification-center-content" style={{ padding: "40px", maxWidth: "900px", margin: "0 auto" }}>
        {error && (
          <div role="alert" style={{ background: "#351b20", border: "1px solid #a34a55", borderRadius: "8px", color: "#ffd6da", display: "flex", justifyContent: "space-between", gap: "16px", padding: "12px 16px", marginBottom: "20px" }}>
            <span>{error}</span>
            <button type="button" onClick={() => {
              setError("");
              setLoading(true);
              fetchNotifications();
              fetchStats();
              fetchPreferences();
            }}>Retry</button>
          </div>
        )}
        {activeFilter === "settings" ? (
          // Preferences UI
          <div style={{
            background: "#0a0a0a",
            border: "2px solid #222",
            borderRadius: "12px",
            padding: "24px"
          }}>
            <h2 style={{ fontSize: "18px", fontWeight: "700", color: "#d4a574", marginBottom: "24px" }}>
              Notification Preferences
            </h2>

            {preferences && (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {/* Notification Types */}
                <div style={{ paddingBottom: "16px", borderBottom: "1px solid #222" }}>
                  <h3 style={{ fontSize: "13px", fontWeight: "700", color: "#fff", marginBottom: "12px" }}>
                    Notification Types
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "12px" }}>
                    {preferenceItems.map(item => (
                      <label key={item.key} style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                        color: "#ccc",
                        cursor: "pointer"
                      }}>
                        <input
                          type="checkbox"
                          checked={Boolean(preferences[item.key])}
                          onChange={(event) => setPreferences((current) => current && ({
                            ...current,
                            [item.key]: event.target.checked,
                          }))}
                          style={{
                            width: "16px",
                            height: "16px",
                            cursor: "pointer"
                          }}
                        />
                        {item.label}
                      </label>
                    ))}
                  </div>
                </div>

                <div style={{ background: "#151515", border: "1px solid #292929", borderRadius: "8px", color: "#aaa", fontSize: "11px", lineHeight: 1.6, padding: "12px" }}>
                  These controls manage in-app alerts. Email delivery is not configured yet, so notification emails and digests are not sent.
                </div>
              </div>
            )}

            <button
              onClick={() => void savePreferences()}
              style={{
                marginTop: "24px",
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
              Save Preferences
            </button>
            {preferenceMessage && <p role="status" style={{ color: preferenceMessage === "Preferences saved." ? "#9be0bd" : "#ff8f8f" }}>{preferenceMessage}</p>}
          </div>
        ) : (
          // Notifications List
          <div>
            {notifications.length === 0 ? (
              <div style={{
                textAlign: "center",
                padding: "60px 20px",
                color: "#666"
              }}>
                <p style={{ fontSize: "16px", marginBottom: "12px" }}>
                  {activeFilter === "unread" ? "All caught up! ✓" : "No notifications yet"}
                </p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {notifications.map(notif => (
                  <div
                    className="notification-center-item"
                    key={notif.id}
                    onClick={() => {
                      if (!notif.is_read) void handleMarkAsRead(notif.id);
                      navigateToRelated(notif);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        if (!notif.is_read) void handleMarkAsRead(notif.id);
                        navigateToRelated(notif);
                      }
                    }}
                    style={{
                      padding: "16px",
                      background: notif.is_read ? "#0a0a0a" : "#1a1a1a",
                      border: notif.is_read ? "1px solid #222" : "2px solid #d4a574",
                      borderRadius: "12px",
                      cursor: "pointer",
                      transition: "all 0.3s",
                      display: "flex",
                      gap: "12px",
                      alignItems: "flex-start"
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = "#d4a574";
                      e.currentTarget.style.backgroundColor = "#0f0f0f";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = notif.is_read ? "#222" : "#d4a574";
                      e.currentTarget.style.backgroundColor = notif.is_read ? "#0a0a0a" : "#1a1a1a";
                    }}
                  >
                    {/* Icon */}
                    <span style={{ fontSize: "20px", flexShrink: 0 }}>
                      {getNotificationIcon(notif.type)}
                    </span>

                    {/* Content */}
                    <div style={{ flex: 1 }}>
                      <h4 style={{
                        fontSize: "13px",
                        fontWeight: "700",
                        color: "#fff",
                        margin: "0 0 4px 0"
                      }}>
                        {notif.title}
                      </h4>
                      {notif.actor_name && (
                        <p style={{
                          fontSize: "11px",
                          color: "#999",
                          margin: "0 0 4px 0"
                        }}>
                          from {notif.actor_name}
                        </p>
                      )}
                      {notif.message && (
                        <p style={{
                          fontSize: "12px",
                          color: "#ccc",
                          margin: "0"
                        }}>
                          {notif.message.substring(0, 100)}...
                        </p>
                      )}
                      <p style={{
                        fontSize: "10px",
                        color: "#666",
                        margin: "4px 0 0 0"
                      }}>
                        {new Date(notif.created_at).toLocaleDateString()} {new Date(notif.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>

                    {/* Action */}
                    {!notif.is_read && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMarkAsRead(notif.id);
                        }}
                        style={{
                          padding: "6px 12px",
                          background: "#d4a574",
                          border: "none",
                          borderRadius: "6px",
                          color: "#000",
                          fontSize: "11px",
                          fontWeight: "700",
                          cursor: "pointer",
                          flexShrink: 0
                        }}
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
