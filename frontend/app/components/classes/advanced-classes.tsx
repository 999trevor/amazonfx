import { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";
import { ClassResourcesViewer } from "./class-resources-viewer";

interface Class {
  id: number;
  title: string;
  description: string;
  starts_at: string;
  duration_minutes: number;
  status: "scheduled" | "cancelled" | "completed" | "in_progress";
  instructor_name?: string;
  instructor_id?: number;
  max_capacity?: number;
  enrolled_count?: number;
  difficulty_level?: "beginner" | "intermediate" | "advanced" | "professional";
}

interface ChatMessage {
  id: number;
  user: string;
  message: string;
  timestamp: string;
}

export function AdvancedClasses() {
  const [classes, setClasses] = useState<Class[]>([]);
  const [filteredClasses, setFilteredClasses] = useState<Class[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionClassId, setActionClassId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState<"all" | "upcoming" | "completed">("upcoming");
  const [selectedClass, setSelectedClass] = useState<Class | null>(null);
  const [enrolled, setEnrolled] = useState<number[]>([]);
  const [showDetails, setShowDetails] = useState(false);
  const [rating, setRating] = useState(5);
  const [ratingFeedback, setRatingFeedback] = useState("");
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingMessage, setRatingMessage] = useState("");

  // Fetch classes
  useEffect(() => {
    fetchClasses();
  }, []);

  const fetchClasses = async () => {
    setError("");
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/classes`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });

      if (response.ok) {
        const data = await response.json();
        setClasses(data.classes || []);
        const enrollmentResponse = await fetch(`${API_URL}/api/classes/user/enrolled`, {
          credentials: "include",
          headers: getAuthHeaders(),
        });
        const enrollmentData = await enrollmentResponse.json() as { classes?: Class[]; error?: string };
        if (!enrollmentResponse.ok) throw new Error(enrollmentData.error ?? "Could not load your class enrollments.");
        setEnrolled((enrollmentData.classes ?? []).map((classItem) => classItem.id));
      } else {
        const data = await response.json() as { error?: string };
        throw new Error(data.error ?? "Could not load available classes.");
      }
    } catch (error) {
      console.error("Failed to fetch classes:", error);
      setError(error instanceof Error ? error.message : "Could not load classes.");
    } finally {
      setLoading(false);
    }
  };

  // Filter and search classes
  useEffect(() => {
    let filtered = classes;

    // Apply status filter
    if (filterStatus === "upcoming") {
      const now = new Date();
      filtered = filtered.filter(
        (c) => new Date(c.starts_at) > now && c.status === "scheduled"
      );
    } else if (filterStatus === "completed") {
      filtered = filtered.filter((c) => c.status === "completed");
    }

    // Apply search
    if (searchTerm) {
      filtered = filtered.filter(
        (c) =>
          c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
          c.description.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    setFilteredClasses(filtered);
  }, [classes, filterStatus, searchTerm]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const getTimeUntil = (startDate: string) => {
    const now = new Date();
    const start = new Date(startDate);
    const diff = start.getTime() - now.getTime();

    if (diff < 0) return "Ended";

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  };

  const handleEnroll = (classId: number) => {
    if (actionClassId !== null) return;
    const isEnrolled = enrolled.includes(classId);
    setActionClassId(classId);
    setError("");
    void fetch(`${API_URL}/api/classes/${classId}${isEnrolled ? "/unenroll" : "/enroll"}`, {
      method: isEnrolled ? "DELETE" : "POST",
      credentials: "include",
      headers: getAuthHeaders(),
    })
      .then(async (response) => {
        const result = await response.json() as { error?: string };
        if (!response.ok) throw new Error(result.error ?? `Could not ${isEnrolled ? "leave" : "join"} this class.`);
        setEnrolled((current) => isEnrolled
          ? current.filter((id) => id !== classId)
          : [...new Set([...current, classId])]);
        setClasses((current) => current.map((classItem) => classItem.id === classId
          ? { ...classItem, enrolled_count: Math.max(0, (classItem.enrolled_count ?? 0) + (isEnrolled ? -1 : 1)) }
          : classItem));
      })
      .catch((enrollError: unknown) => {
        setError(enrollError instanceof Error ? enrollError.message : "Could not update your class enrollment.");
      })
      .finally(() => setActionClassId(null));
  };

  const submitRating = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedClass || ratingBusy) return;
    setRatingBusy(true);
    setRatingMessage("");
    try {
      const response = await fetch(`${API_URL}/api/classes/${selectedClass.id}/rate`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ rating, feedback: ratingFeedback.trim() || undefined }),
      });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not submit your class rating.");
      setRatingMessage(result.message ?? "Your rating was saved.");
    } catch (requestError) {
      setRatingMessage(requestError instanceof Error ? requestError.message : "Could not submit your class rating.");
    } finally {
      setRatingBusy(false);
    }
  };

  const getDifficultyColor = (level?: string) => {
    switch (level) {
      case "beginner":
        return "#4CAF50";
      case "intermediate":
        return "#2196F3";
      case "advanced":
        return "#FF9800";
      case "professional":
        return "#9C27B0";
      default:
        return "#666";
    }
  };

  const getDifficultyIcon = (level?: string) => {
    switch (level) {
      case "beginner":
        return "🌱";
      case "intermediate":
        return "📊";
      case "advanced":
        return "🚀";
      case "professional":
        return "💎";
      default:
        return "📚";
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "scheduled":
        return { label: "Upcoming", color: "#2196F3", bg: "#E3F2FD" };
      case "in_progress":
        return { label: "Live Now", color: "#4CAF50", bg: "#E8F5E9" };
      case "completed":
        return { label: "Completed", color: "#9E9E9E", bg: "#F5F5F5" };
      case "cancelled":
        return { label: "Cancelled", color: "#F44336", bg: "#FFEBEE" };
      default:
        return { label: status, color: "#666", bg: "#F5F5F5" };
    }
  };

  if (loading) {
    return (
      <div style={{ padding: "40px", textAlign: "center", color: "#999" }}>
        <div style={{ fontSize: "18px", fontWeight: "600" }}>Loading classes...</div>
      </div>
    );
  }

  return (
    <div style={{ padding: "40px", background: "#000", minHeight: "100vh" }}>
      <div style={{ maxWidth: "1400px", margin: "0 auto" }}>
        {/* Header */}
        <div style={{ marginBottom: "40px" }}>
          <h1 style={{ fontSize: "32px", fontWeight: "900", color: "#fff", marginBottom: "8px" }}>
            🎓 LIVE CLASSES
          </h1>
          <p style={{ fontSize: "14px", color: "#999" }}>
            {filteredClasses.length} {filteredClasses.length === 1 ? "class" : "classes"} available
          </p>
        </div>

        {error && (
          <div className="class-action-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => void fetchClasses()}>Retry</button>
          </div>
        )}

        {/* Controls */}
        <div
          style={{
            display: "flex",
            gap: "16px",
            marginBottom: "32px",
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          {/* Search */}
          <input
            type="text"
            placeholder="Search classes..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              flex: 1,
              minWidth: "250px",
              padding: "12px 16px",
              background: "#0a0a0a",
              border: "2px solid #222",
              borderRadius: "8px",
              color: "#fff",
              fontSize: "14px",
              fontWeight: "500",
            }}
          />

          {/* Filter Tabs */}
          <div style={{ display: "flex", gap: "8px" }}>
            {(["upcoming", "completed", "all"] as const).map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                style={{
                  padding: "10px 16px",
                  background: filterStatus === status ? "#d4a574" : "#0a0a0a",
                  border: `2px solid ${filterStatus === status ? "#d4a574" : "#222"}`,
                  borderRadius: "6px",
                  color: filterStatus === status ? "#000" : "#fff",
                  fontSize: "13px",
                  fontWeight: "700",
                  cursor: "pointer",
                  textTransform: "uppercase",
                  transition: "all 0.2s",
                }}
              >
                {status === "all" ? "All" : status === "upcoming" ? "Upcoming" : "Completed"}
              </button>
            ))}
          </div>
        </div>

        {/* Classes Grid */}
        {filteredClasses.length === 0 ? (
          <div
            style={{
              padding: "60px 40px",
              textAlign: "center",
              background: "#0a0a0a",
              borderRadius: "12px",
              border: "2px solid #222",
              color: "#999",
            }}
          >
            <div style={{ fontSize: "48px", marginBottom: "16px" }}>📭</div>
            <div style={{ fontSize: "16px", fontWeight: "600" }}>No classes found</div>
            <p style={{ fontSize: "14px", marginTop: "8px", color: "#666" }}>
              {searchTerm ? "Try adjusting your search" : "Check back soon for new classes!"}
            </p>
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(350px, 1fr))",
              gap: "24px",
            }}
          >
            {filteredClasses.map((classItem) => {
              const isEnrolled = enrolled.includes(classItem.id);
              const badge = getStatusBadge(classItem.status);
              const timeUntil = getTimeUntil(classItem.starts_at);
              const isUpcoming = new Date(classItem.starts_at) > new Date() && classItem.status === "scheduled";

              return (
                <div
                  key={classItem.id}
                  style={{
                    background: "#0a0a0a",
                    border: "2px solid #222",
                    borderRadius: "16px",
                    overflow: "hidden",
                    transition: "all 0.3s",
                    cursor: "pointer",
                  }}
                  onMouseEnter={(e) => {
                    const el = e.currentTarget;
                    el.style.borderColor = "#d4a574";
                    el.style.boxShadow = "0 8px 24px rgba(212, 165, 116, 0.2)";
                    el.style.transform = "translateY(-4px)";
                  }}
                  onMouseLeave={(e) => {
                    const el = e.currentTarget;
                    el.style.borderColor = "#222";
                    el.style.boxShadow = "none";
                    el.style.transform = "translateY(0)";
                  }}
                >
                  {/* Card Header */}
                  <div style={{ padding: "24px", borderBottom: "1px solid #222" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", marginBottom: "12px" }}>
                      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        {classItem.difficulty_level && (
                          <div
                            style={{
                              padding: "4px 8px",
                              background: getDifficultyColor(classItem.difficulty_level) + "20",
                              border: `1px solid ${getDifficultyColor(classItem.difficulty_level)}`,
                              borderRadius: "4px",
                              fontSize: "11px",
                              fontWeight: "700",
                              color: getDifficultyColor(classItem.difficulty_level),
                              textTransform: "uppercase",
                            }}
                          >
                            {getDifficultyIcon(classItem.difficulty_level)} {classItem.difficulty_level}
                          </div>
                        )}
                      </div>
                      <div
                        style={{
                          padding: "6px 12px",
                          background: badge.bg,
                          color: badge.color,
                          borderRadius: "4px",
                          fontSize: "11px",
                          fontWeight: "700",
                          textTransform: "uppercase",
                        }}
                      >
                        {badge.label}
                      </div>
                    </div>

                    <h3 style={{ fontSize: "18px", fontWeight: "800", color: "#fff", marginBottom: "8px", lineHeight: "1.3" }}>
                      {classItem.title}
                    </h3>

                    <p style={{ fontSize: "13px", color: "#999", lineHeight: "1.4" }}>
                      {classItem.description.length > 80 ? `${classItem.description.slice(0, 80)}…` : classItem.description}
                    </p>
                  </div>

                  {/* Card Body */}
                  <div style={{ padding: "16px 24px", background: "#050505" }}>
                    {/* Date & Time */}
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", fontSize: "13px", color: "#ccc" }}>
                      <span>📅</span>
                      <span>{formatDate(classItem.starts_at)}</span>
                      <span style={{ color: "#666" }}>•</span>
                      <span>🕐</span>
                      <span>{formatTime(classItem.starts_at)}</span>
                    </div>

                    {/* Duration & Capacity */}
                    <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "16px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "#999" }}>
                        <span>⏱️</span>
                        <span>{classItem.duration_minutes} min</span>
                      </div>
                      {classItem.enrolled_count && classItem.max_capacity && (
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "#999" }}>
                          <span>👥</span>
                          <span>
                            {classItem.enrolled_count}/{classItem.max_capacity}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Instructor */}
                    {classItem.instructor_name && (
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px", fontSize: "13px", color: "#d4a574" }}>
                        <span>👨‍🏫</span>
                        <span>{classItem.instructor_name}</span>
                      </div>
                    )}

                    {/* Time Until */}
                    {isUpcoming && (
                      <div
                        style={{
                          padding: "8px 12px",
                          background: "#d4a574" + "20",
                          border: "1px solid #d4a574",
                          borderRadius: "6px",
                          fontSize: "12px",
                          fontWeight: "700",
                          color: "#d4a574",
                          marginBottom: "16px",
                          textAlign: "center",
                        }}
                      >
                        🔥 Starts in {timeUntil}
                      </div>
                    )}
                  </div>

                  {/* Card Footer */}
                  <div style={{ padding: "16px 24px", borderTop: "1px solid #222", display: "flex", gap: "8px" }}>
                    <button
                      onClick={() => {
                        setSelectedClass(classItem);
                        setShowDetails(true);
                      }}
                      style={{
                        flex: 1,
                        padding: "10px 16px",
                        background: "transparent",
                        border: "2px solid #d4a574",
                        borderRadius: "6px",
                        color: "#d4a574",
                        fontSize: "13px",
                        fontWeight: "700",
                        cursor: "pointer",
                        textTransform: "uppercase",
                        transition: "all 0.2s",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "#d4a574";
                        e.currentTarget.style.color = "#000";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "transparent";
                        e.currentTarget.style.color = "#d4a574";
                      }}
                    >
                      View Details
                    </button>
                    {isUpcoming && (
                      <button
                        onClick={() => handleEnroll(classItem.id)}
                        disabled={actionClassId === classItem.id}
                        style={{
                          flex: 1,
                          padding: "10px 16px",
                          background: isEnrolled ? "#4CAF50" : "#d4a574",
                          border: "none",
                          borderRadius: "6px",
                          color: "#000",
                          fontSize: "13px",
                          fontWeight: "700",
                          cursor: "pointer",
                          textTransform: "uppercase",
                          transition: "all 0.2s",
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.opacity = "0.8";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.opacity = "1";
                        }}
                      >
                        {actionClassId === classItem.id ? "Updating…" : isEnrolled ? "✓ Enrolled" : "Enroll"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Details Modal */}
        {showDetails && selectedClass && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0, 0, 0, 0.8)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              backdropFilter: "blur(4px)",
            }}
            onClick={() => setShowDetails(false)}
          >
            <div
              style={{
                background: "#0a0a0a",
                border: "2px solid #222",
                borderRadius: "16px",
                padding: "32px",
                maxWidth: "600px",
                width: "90%",
                maxHeight: "80vh",
                overflow: "auto",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Close Button */}
              <button
                onClick={() => setShowDetails(false)}
                style={{
                  position: "absolute",
                  top: "20px",
                  right: "20px",
                  background: "transparent",
                  border: "none",
                  color: "#999",
                  fontSize: "24px",
                  cursor: "pointer",
                  fontWeight: "700",
                }}
              >
                ✕
              </button>

              {/* Title */}
              <h2 style={{ fontSize: "24px", fontWeight: "900", color: "#fff", marginBottom: "16px" }}>
                {selectedClass.title}
              </h2>

              {/* Details */}
              <div style={{ marginBottom: "24px", borderBottom: "1px solid #222", paddingBottom: "24px" }}>
                <div style={{ marginBottom: "16px" }}>
                  <div style={{ fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase", marginBottom: "4px" }}>
                    📅 Date & Time
                  </div>
                  <div style={{ fontSize: "14px", color: "#ccc" }}>
                    {formatDate(selectedClass.starts_at)} at {formatTime(selectedClass.starts_at)}
                  </div>
                </div>

                <div style={{ marginBottom: "16px" }}>
                  <div style={{ fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase", marginBottom: "4px" }}>
                    ⏱️ Duration
                  </div>
                  <div style={{ fontSize: "14px", color: "#ccc" }}>{selectedClass.duration_minutes} minutes</div>
                </div>

                {selectedClass.instructor_name && (
                  <div style={{ marginBottom: "16px" }}>
                    <div style={{ fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase", marginBottom: "4px" }}>
                      👨‍🏫 Instructor
                    </div>
                    <div style={{ fontSize: "14px", color: "#ccc" }}>{selectedClass.instructor_name}</div>
                  </div>
                )}

                {selectedClass.difficulty_level && (
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase", marginBottom: "4px" }}>
                      📊 Level
                    </div>
                    <div
                      style={{
                        display: "inline-block",
                        padding: "6px 12px",
                        background: getDifficultyColor(selectedClass.difficulty_level) + "20",
                        border: `1px solid ${getDifficultyColor(selectedClass.difficulty_level)}`,
                        borderRadius: "4px",
                        fontSize: "12px",
                        fontWeight: "700",
                        color: getDifficultyColor(selectedClass.difficulty_level),
                        textTransform: "uppercase",
                      }}
                    >
                      {getDifficultyIcon(selectedClass.difficulty_level)} {selectedClass.difficulty_level}
                    </div>
                  </div>
                )}
              </div>

              {/* Description */}
              <div style={{ marginBottom: "24px" }}>
                <div style={{ fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase", marginBottom: "8px" }}>
                  📝 Description
                </div>
                <p style={{ fontSize: "14px", color: "#ccc", lineHeight: "1.6" }}>{selectedClass.description}</p>
              </div>

              {/* Resources & Livestreams */}
              <div style={{ marginBottom: "24px", borderTop: "1px solid #222", paddingTop: "24px" }}>
                <ClassResourcesViewer classId={selectedClass.id} className={selectedClass.title} />
              </div>

              {selectedClass.status === "completed" && enrolled.includes(selectedClass.id) && (
                <form className="class-rating-form" onSubmit={(event) => void submitRating(event)}>
                  <h3>How was this class?</h3>
                  <label>
                    Your rating
                    <select value={rating} onChange={(event) => setRating(Number(event.target.value))}>
                      {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} / 5</option>)}
                    </select>
                  </label>
                  <label>
                    Feedback (optional)
                    <textarea
                      value={ratingFeedback}
                      maxLength={2000}
                      onChange={(event) => setRatingFeedback(event.target.value)}
                      placeholder="What was useful? What could be improved?"
                    />
                  </label>
                  <button type="submit" disabled={ratingBusy}>
                    {ratingBusy ? "Saving…" : "Submit rating"}
                  </button>
                  {ratingMessage && <p role="status">{ratingMessage}</p>}
                </form>
              )}

              {/* Action Button */}
              {new Date(selectedClass.starts_at) > new Date() && selectedClass.status === "scheduled" && (
                <button
                  onClick={() => {
                    handleEnroll(selectedClass.id);
                    setShowDetails(false);
                  }}
                  style={{
                    width: "100%",
                    padding: "14px 20px",
                    background: enrolled.includes(selectedClass.id) ? "#4CAF50" : "#d4a574",
                    border: "none",
                    borderRadius: "8px",
                    color: "#000",
                    fontSize: "14px",
                    fontWeight: "700",
                    cursor: "pointer",
                    textTransform: "uppercase",
                    transition: "all 0.2s",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.opacity = "0.8";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.opacity = "1";
                  }}
                >
                  {enrolled.includes(selectedClass.id) ? "✓ Enrolled" : "Enroll Now"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
