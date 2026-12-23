import { useState, useEffect, useCallback } from "react";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";

interface ClassResource {
  id: number;
  title: string;
  description?: string;
  file_type: "pdf" | "document" | "image" | "video" | "spreadsheet" | "other";
  file_url: string | null;
  file_name: string | null;
  file_size_mb?: number;
  download_count: number;
  created_at: string;
}

interface Livestream {
  id: number;
  title: string;
  description?: string;
  scheduled_start_at: string;
  scheduled_end_at: string;
  stream_url?: string;
  stream_provider: "youtube" | "twitch" | "custom" | "jitsi" | "zoom";
  stream_status: "scheduled" | "live" | "ended" | "cancelled";
  viewer_count: number;
  recording_available: boolean;
  recording_url?: string;
  allow_comments: boolean;
  allow_q_and_a: boolean;
  created_at: string;
}

interface Props {
  classId: number;
  className: string;
}

export function ClassResourcesViewer({ classId, className }: Props) {
  const [tab, setTab] = useState<"resources" | "livestreams">("resources");
  const [resources, setResources] = useState<ClassResource[]>([]);
  const [livestreams, setLivestreams] = useState<Livestream[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLivestream, setSelectedLivestream] = useState<Livestream | null>(null);
  const [resourceError, setResourceError] = useState("");
  const [livestreamError, setLivestreamError] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [downloadingResourceId, setDownloadingResourceId] = useState<number | null>(null);

  const loadResources = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/api/classes/${classId}/resources`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });

      const data = await response.json() as { resources?: ClassResource[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not load class resources.");
      setResources(data.resources ?? []);
      setResourceError("");
    } catch (error) {
      console.error("Failed to load resources:", error);
      setResourceError(error instanceof Error ? error.message : "Could not load class resources.");
    } finally {
      setLoading(false);
    }
  }, [classId]);

  const loadLivestreams = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/api/classes/${classId}/livestreams`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const data = await response.json() as { livestreams?: Livestream[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not load class livestreams.");
      setLivestreams(data.livestreams ?? []);
      setLivestreamError("");
    } catch (error) {
      console.error("Failed to load livestreams:", error);
      setLivestreamError(error instanceof Error ? error.message : "Could not load class livestreams.");
    }
  }, [classId]);

  useEffect(() => {
    const refresh = () => {
      void loadResources();
      void loadLivestreams();
    };
    refresh();
    const interval = window.setInterval(refresh, 30_000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadResources, loadLivestreams]);

  const handleDownloadResource = async (resource: ClassResource) => {
    setDownloadingResourceId(resource.id);
    setDownloadError("");
    try {
      const response = await fetch(`${API_URL}/api/classes/${classId}/resources/${resource.id}/download`, {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? "Could not download this resource.");
      }

      if (response.headers.get("content-type")?.includes("application/json")) {
        const data = await response.json() as { file_url: string };
        const opened = window.open(data.file_url, "_blank");
        if (opened) opened.opener = null;
      } else {
        const fileUrl = URL.createObjectURL(await response.blob());
        const anchor = document.createElement("a");
        anchor.href = fileUrl;
        anchor.download = resource.file_name || resource.title;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(fileUrl), 60_000);
      }
      setResources((current) => current.map((item) => item.id === resource.id
        ? { ...item, download_count: item.download_count + 1 }
        : item));
    } catch (error) {
      console.error("Failed to download:", error);
      setDownloadError(error instanceof Error ? error.message : "Could not download this resource.");
    } finally {
      setDownloadingResourceId(null);
    }
  };

  const handleJoinLivestream = async (livestreamId: number) => {
    setLivestreamError("");
    try {
      const response = await fetch(`${API_URL}/api/classes/${classId}/livestreams/${livestreamId}/join`, {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
      });

      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not join this livestream.");
      setSelectedLivestream(livestreams.find((ls) => ls.id === livestreamId) || null);
    } catch (error) {
      console.error("Failed to join livestream:", error);
      setLivestreamError(error instanceof Error ? error.message : "Could not join this livestream.");
    }
  };

  const getFileTypeIcon = (type: string) => {
    const icons: Record<string, string> = {
      pdf: "📄",
      document: "📝",
      image: "🖼️",
      video: "🎥",
      spreadsheet: "📊",
      other: "📦",
    };
    return icons[type] || "📦";
  };

  const getStreamStatusBadge = (status: string) => {
    const styles: Record<string, { bg: string; color: string; label: string; icon: string }> = {
      scheduled: {
        bg: "#e3f2fd",
        color: "#1976d2",
        label: "Scheduled",
        icon: "📅",
      },
      live: {
        bg: "#fff3e0",
        color: "#f57c00",
        label: "Live Now",
        icon: "🔴",
      },
      ended: {
        bg: "#f5f5f5",
        color: "#999",
        label: "Ended",
        icon: "✅",
      },
      cancelled: {
        bg: "#ffebee",
        color: "#d32f2f",
        label: "Cancelled",
        icon: "❌",
      },
    };
    const style = styles[status] || styles.scheduled;
    return (
      <span
        style={{
          display: "inline-block",
          padding: "6px 14px",
          background: style.bg,
          color: style.color,
          borderRadius: "20px",
          fontSize: "12px",
          fontWeight: "600",
        }}
      >
        {style.icon} {style.label}
      </span>
    );
  };

  const getStreamProviderInfo = (provider: string) => {
    const info: Record<string, { icon: string; name: string }> = {
      youtube: { icon: "📺", name: "YouTube" },
      twitch: { icon: "🎮", name: "Twitch" },
      zoom: { icon: "👥", name: "Zoom" },
      jitsi: { icon: "💻", name: "Jitsi" },
      custom: { icon: "🎯", name: "Custom Stream" },
    };
    return info[provider] || { icon: "🎥", name: "Stream" };
  };

  if (loading) {
    return (
      <div style={{ padding: "40px", textAlign: "center", color: "#999" }}>
        <div style={{ fontSize: "18px", fontWeight: "600" }}>Loading resources...</div>
      </div>
    );
  }

  return (
    <div style={{ padding: "20px" }}>
      {/* Livestream Modal */}
      {selectedLivestream && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.9)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "20px",
          }}
          onClick={() => setSelectedLivestream(null)}
        >
          <div
            style={{
              background: "#1a1a1a",
              borderRadius: "12px",
              maxWidth: "900px",
              width: "100%",
              maxHeight: "90vh",
              overflow: "auto",
              padding: "24px",
              border: "2px solid #d4a574",
              position: "relative",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close Button */}
            <button
              onClick={() => setSelectedLivestream(null)}
              style={{
                position: "absolute",
                top: "16px",
                right: "16px",
                background: "transparent",
                border: "none",
                color: "#d4a574",
                fontSize: "28px",
                cursor: "pointer",
                padding: "0",
                width: "40px",
                height: "40px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              ✕
            </button>

            {/* Livestream Player */}
            <div style={{ marginBottom: "24px" }}>
              <h2 style={{ margin: "0 0 16px", color: "#fff", fontSize: "24px" }}>
                {selectedLivestream.title}
              </h2>

              {/* Stream Embed */}
              {selectedLivestream.stream_url && (
                <div
                  style={{
                    background: "#000",
                    borderRadius: "8px",
                    overflow: "hidden",
                    marginBottom: "16px",
                    aspectRatio: "16/9",
                  }}
                >
                  {selectedLivestream.stream_provider === "youtube" && selectedLivestream.stream_url.includes("youtube") ? (
                    <iframe
                      width="100%"
                      height="100%"
                      src={selectedLivestream.stream_url.replace("watch?v=", "embed/")}
                      title={selectedLivestream.title}
                      frameBorder="0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      style={{ border: "none" }}
                    />
                  ) : selectedLivestream.stream_provider === "twitch" ? (
                    <iframe
                      width="100%"
                      height="100%"
                      src={selectedLivestream.stream_url}
                      title={selectedLivestream.title}
                      frameBorder="0"
                      allow="autoplay; fullscreen"
                      style={{ border: "none" }}
                    />
                  ) : (
                    <div
                      style={{
                        width: "100%",
                        height: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#999",
                      }}
                    >
                      <a
                        href={selectedLivestream.stream_url}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          padding: "16px 32px",
                          background: "#d4a574",
                          color: "#000",
                          borderRadius: "8px",
                          textDecoration: "none",
                          fontWeight: "600",
                          fontSize: "16px",
                        }}
                      >
                        Open Livestream
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* Stream Info */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                <div style={{ background: "#0a0a0a", padding: "16px", borderRadius: "8px" }}>
                  <div style={{ fontSize: "12px", color: "#999", marginBottom: "8px", fontWeight: "600" }}>
                    STATUS
                  </div>
                  <div>{getStreamStatusBadge(selectedLivestream.stream_status)}</div>
                </div>

                <div style={{ background: "#0a0a0a", padding: "16px", borderRadius: "8px" }}>
                  <div style={{ fontSize: "12px", color: "#999", marginBottom: "8px", fontWeight: "600" }}>
                    PROVIDER
                  </div>
                  <div style={{ fontSize: "16px" }}>
                    {getStreamProviderInfo(selectedLivestream.stream_provider).icon}{" "}
                    {getStreamProviderInfo(selectedLivestream.stream_provider).name}
                  </div>
                </div>

                <div style={{ background: "#0a0a0a", padding: "16px", borderRadius: "8px" }}>
                  <div style={{ fontSize: "12px", color: "#999", marginBottom: "8px", fontWeight: "600" }}>
                    START TIME
                  </div>
                  <div style={{ fontSize: "14px", color: "#d4a574" }}>
                    {new Date(selectedLivestream.scheduled_start_at).toLocaleString()}
                  </div>
                </div>

                <div style={{ background: "#0a0a0a", padding: "16px", borderRadius: "8px" }}>
                  <div style={{ fontSize: "12px", color: "#999", marginBottom: "8px", fontWeight: "600" }}>
                    VIEWERS
                  </div>
                  <div style={{ fontSize: "16px", fontWeight: "600" }}>👁️ {selectedLivestream.viewer_count}</div>
                </div>
              </div>

              {/* Recording Available */}
              {selectedLivestream.recording_available && selectedLivestream.recording_url && (
                <div
                  style={{
                    marginTop: "16px",
                    padding: "16px",
                    background: "#0a0a0a",
                    borderRadius: "8px",
                    border: "1px solid #d4a574",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <span style={{ fontSize: "20px" }}>📹</span>
                    <div>
                      <div style={{ fontWeight: "600", color: "#d4a574" }}>Recording Available</div>
                      <div style={{ fontSize: "13px", color: "#999" }}>
                        Watch the recording of this livestream
                      </div>
                    </div>
                    <button
                      onClick={() => window.open(selectedLivestream.recording_url, "_blank")}
                      style={{
                        marginLeft: "auto",
                        padding: "10px 20px",
                        background: "#d4a574",
                        color: "#000",
                        border: "none",
                        borderRadius: "6px",
                        cursor: "pointer",
                        fontWeight: "600",
                      }}
                    >
                      Watch Recording
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Description */}
            {selectedLivestream.description && (
              <div style={{ marginBottom: "24px" }}>
                <h3 style={{ margin: "0 0 12px", color: "#d4a574", fontSize: "16px" }}>About this Livestream</h3>
                <p style={{ margin: 0, color: "#ccc", lineHeight: "1.6" }}>
                  {selectedLivestream.description}
                </p>
              </div>
            )}

            {/* Features */}
            <div style={{ marginBottom: "24px" }}>
              <h3 style={{ margin: "0 0 12px", color: "#d4a574", fontSize: "16px" }}>Features</h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
                {selectedLivestream.allow_comments && (
                  <div
                    style={{
                      padding: "8px 16px",
                      background: "#0a0a0a",
                      border: "1px solid #333",
                      borderRadius: "6px",
                      fontSize: "13px",
                      color: "#ccc",
                    }}
                  >
                    💬 Comments Enabled
                  </div>
                )}
                {selectedLivestream.allow_q_and_a && (
                  <div
                    style={{
                      padding: "8px 16px",
                      background: "#0a0a0a",
                      border: "1px solid #333",
                      borderRadius: "6px",
                      fontSize: "13px",
                      color: "#ccc",
                    }}
                  >
                    ❓ Q&A Enabled
                  </div>
                )}
              </div>
            </div>

            {/* Join Button */}
            {selectedLivestream.stream_url && (
              <button
                onClick={() => window.open(selectedLivestream.stream_url, "_blank")}
                style={{
                  width: "100%",
                  padding: "16px",
                  background: "linear-gradient(135deg, #d4a574 0%, #c89d5d 100%)",
                  color: "#000",
                  border: "none",
                  borderRadius: "8px",
                  fontSize: "16px",
                  fontWeight: "700",
                  cursor: "pointer",
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                }}
              >
                🔴 Join Livestream
              </button>
            )}
          </div>
        </div>
      )}

      {/* Header */}
      <div style={{ marginBottom: "24px" }}>
        <h3 style={{ margin: "0 0 16px", fontSize: "20px", fontWeight: "600" }}>
          📚 {className}
        </h3>

        {/* Tabs */}
        <div
          style={{
            display: "flex",
            gap: "8px",
            borderBottom: "2px solid #e0e0e0",
          }}
        >
          <button
            onClick={() => setTab("resources")}
            style={{
              padding: "12px 20px",
              background: "none",
              border: "none",
              borderBottom: tab === "resources" ? "3px solid #6bb998" : "none",
              color: tab === "resources" ? "#6bb998" : "#999",
              cursor: "pointer",
              fontWeight: tab === "resources" ? "700" : "500",
              fontSize: "14px",
              transition: "all 0.3s",
            }}
          >
            📥 Resources ({resources.length})
          </button>
          <button
            onClick={() => setTab("livestreams")}
            style={{
              padding: "12px 20px",
              background: "none",
              border: "none",
              borderBottom: tab === "livestreams" ? "3px solid #6bb998" : "none",
              color: tab === "livestreams" ? "#6bb998" : "#999",
              cursor: "pointer",
              fontWeight: tab === "livestreams" ? "700" : "500",
              fontSize: "14px",
              transition: "all 0.3s",
            }}
          >
            🎥 Livestreams ({livestreams.length})
          </button>
        </div>
      </div>

      {/* Resources Tab */}
      {tab === "resources" && (
        <div>
          {resourceError && (
            <div role="alert" style={{ marginBottom: "16px", padding: "12px 16px", borderRadius: "8px", background: "#ffebee", color: "#b71c1c" }}>
              {resourceError}{" "}
              <button type="button" onClick={() => void loadResources()} style={{ marginLeft: "8px" }}>
                Retry
              </button>
            </div>
          )}
          {downloadError && (
            <div role="alert" style={{ marginBottom: "16px", padding: "12px 16px", borderRadius: "8px", background: "#ffebee", color: "#b71c1c" }}>
              {downloadError}
            </div>
          )}
          {resources.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "60px 20px",
                background: "#f9f9f9",
                borderRadius: "12px",
                color: "#999",
              }}
            >
              <div style={{ fontSize: "48px", marginBottom: "16px" }}>📥</div>
              <div style={{ fontSize: "16px", fontWeight: "600" }}>
                {resourceError ? "Resources could not be loaded" : "No Resources Available"}
              </div>
              <p style={{ fontSize: "14px", marginTop: "8px", color: "#bbb" }}>
                {resourceError ? "Retry to check for class materials." : "Check back later for class materials"}
              </p>
            </div>
          ) : (
            <div style={{ display: "grid", gap: "12px" }}>
              {resources.map((resource) => (
                <div
                  key={resource.id}
                  style={{
                    background: "white",
                    border: "1px solid #e0e0e0",
                    borderRadius: "12px",
                    padding: "20px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    transition: "all 0.3s",
                    cursor: "pointer",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.1)";
                    e.currentTarget.style.transform = "translateY(-2px)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.boxShadow = "none";
                    e.currentTarget.style.transform = "translateY(0)";
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
                      <span style={{ fontSize: "32px" }}>{getFileTypeIcon(resource.file_type)}</span>
                      <div>
                        <div style={{ fontWeight: "600", color: "#333", fontSize: "16px" }}>
                          {resource.title}
                        </div>
                        <div style={{ fontSize: "12px", color: "#999", marginTop: "4px" }}>
                          {resource.file_type.toUpperCase()}
                          {resource.file_size_mb && ` • ${resource.file_size_mb} MB`}
                          {resource.download_count > 0 && ` • ⬇️ ${resource.download_count}`}
                        </div>
                      </div>
                    </div>
                    {resource.description && (
                      <div style={{ fontSize: "13px", color: "#666", marginLeft: "44px" }}>
                        {resource.description}
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => void handleDownloadResource(resource)}
                    disabled={downloadingResourceId === resource.id}
                    style={{
                      padding: "12px 24px",
                      background: "linear-gradient(135deg, #6bb998 0%, #5aa987 100%)",
                      color: "white",
                      border: "none",
                      borderRadius: "8px",
                      cursor: downloadingResourceId === resource.id ? "wait" : "pointer",
                      fontSize: "14px",
                      fontWeight: "600",
                      marginLeft: "16px",
                      whiteSpace: "nowrap",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      transition: "all 0.3s",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = "scale(1.05)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = "scale(1)";
                    }}
                  >
                    {downloadingResourceId === resource.id ? "Downloading..." : "⬇️ Download"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Livestreams Tab */}
      {tab === "livestreams" && (
        <div>
          {livestreamError && (
            <div role="alert" style={{ marginBottom: "16px", padding: "12px 16px", borderRadius: "8px", background: "#ffebee", color: "#b71c1c" }}>
              {livestreamError}{" "}
              <button type="button" onClick={() => void loadLivestreams()} style={{ marginLeft: "8px" }}>
                Retry
              </button>
            </div>
          )}
          {livestreams.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "60px 20px",
                background: "#f9f9f9",
                borderRadius: "12px",
                color: "#999",
              }}
            >
              <div style={{ fontSize: "48px", marginBottom: "16px" }}>🎥</div>
              <div style={{ fontSize: "16px", fontWeight: "600" }}>No Livestreams Scheduled</div>
              <p style={{ fontSize: "14px", marginTop: "8px", color: "#bbb" }}>
                Check back soon for live tutorial sessions
              </p>
            </div>
          ) : (
            <div style={{ display: "grid", gap: "12px" }}>
              {livestreams.map((stream) => {
                const startDate = new Date(stream.scheduled_start_at);
                const endDate = new Date(stream.scheduled_end_at);
                const now = new Date();
                const isUpcoming = stream.stream_status === "scheduled" && startDate > now;
                const isLive = stream.stream_status === "live"
                  || (stream.stream_status === "scheduled" && startDate <= now && endDate > now);
                const streamStatus = stream.stream_status === "ended" || stream.stream_status === "cancelled"
                  ? stream.stream_status
                  : isLive ? "live" : isUpcoming ? "scheduled" : "ended";

                return (
                  <div
                    key={stream.id}
                    style={{
                      background: isLive ? "linear-gradient(135deg, #fff3e0 0%, #ffe0b2 100%)" : "white",
                      border: isLive ? "2px solid #ff9800" : "1px solid #e0e0e0",
                      borderRadius: "12px",
                      padding: "20px",
                      transition: "all 0.3s",
                    }}
                    onMouseEnter={(e) => {
                      if (!isLive) {
                        e.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.1)";
                        e.currentTarget.style.transform = "translateY(-2px)";
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isLive) {
                        e.currentTarget.style.boxShadow = "none";
                        e.currentTarget.style.transform = "translateY(0)";
                      }
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "start", justifyContent: "space-between", gap: "16px" }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
                          <span style={{ fontSize: "28px" }}>🎥</span>
                          <div>
                            <div style={{ fontWeight: "600", color: "#333", fontSize: "18px" }}>
                              {stream.title}
                            </div>
                            <div style={{ fontSize: "13px", color: "#666", marginTop: "4px" }}>
                              {startDate.toLocaleDateString()} • {startDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} -{" "}
                              {endDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </div>
                          </div>
                        </div>

                        {stream.description && (
                          <div style={{ fontSize: "13px", color: "#666", marginLeft: "40px", marginBottom: "12px" }}>
                            {stream.description}
                          </div>
                        )}

                        <div style={{ display: "flex", gap: "12px", marginLeft: "40px", flexWrap: "wrap" }}>
                          {getStreamStatusBadge(streamStatus)}
                          <span
                            style={{
                              display: "inline-block",
                              padding: "6px 14px",
                              background: "#f0f0f0",
                              color: "#666",
                              borderRadius: "20px",
                              fontSize: "12px",
                              fontWeight: "600",
                            }}
                          >
                            {getStreamProviderInfo(stream.stream_provider).icon}{" "}
                            {getStreamProviderInfo(stream.stream_provider).name}
                          </span>
                          {stream.viewer_count > 0 && (
                            <span
                              style={{
                                display: "inline-block",
                                padding: "6px 14px",
                                background: "#e8f5e9",
                                color: "#2e7d32",
                                borderRadius: "20px",
                                fontSize: "12px",
                                fontWeight: "600",
                              }}
                            >
                              👁️ {stream.viewer_count} watching
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                        {stream.stream_url ? (
                          <button
                            onClick={() => {
                              if (isLive) void handleJoinLivestream(stream.id);
                              else setSelectedLivestream(stream);
                            }}
                            style={{
                              padding: "12px 24px",
                              background: isLive
                                ? "linear-gradient(135deg, #ff6b6b 0%, #ff5252 100%)"
                                : "linear-gradient(135deg, #6bb998 0%, #5aa987 100%)",
                              color: "white",
                              border: "none",
                              borderRadius: "8px",
                              cursor: "pointer",
                              fontSize: "13px",
                              fontWeight: "700",
                              whiteSpace: "nowrap",
                              textTransform: "uppercase",
                              letterSpacing: "0.5px",
                              transition: "all 0.3s",
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.transform = "scale(1.05)";
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.transform = "scale(1)";
                            }}
                          >
                            {isLive ? "🔴 Join Now" : isUpcoming ? "View stream" : "View"}
                          </button>
                        ) : null}

                        {stream.recording_available && stream.recording_url && (
                          <button
                            onClick={() => window.open(stream.recording_url, "_blank")}
                            style={{
                              padding: "12px 24px",
                              background: "#e3f2fd",
                              color: "#1976d2",
                              border: "none",
                              borderRadius: "8px",
                              cursor: "pointer",
                              fontSize: "13px",
                              fontWeight: "700",
                              whiteSpace: "nowrap",
                              textTransform: "uppercase",
                              letterSpacing: "0.5px",
                            }}
                          >
                            📹 Replay
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
