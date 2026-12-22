import { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";
import { ClassResourcesLivestream } from "./class-resources-livestream";

interface Class {
  id: number;
  title: string;
  description: string;
  starts_at: string;
  duration_minutes: number;
  status: "scheduled" | "in_progress" | "cancelled" | "completed";
  instructor_id?: number;
  instructor_name?: string;
  max_capacity?: number;
  difficulty_level?: string;
}

interface AttendanceRecord {
  id: number;
  user_id: number;
  name: string;
  email: string;
  attendance_status: "registered" | "attended" | "missed" | "excused";
  enrolled_at: string;
  attended_at?: string;
}

interface AttendanceStats {
  total_enrolled?: number;
  attended?: number;
  missed?: number;
  excused?: number;
}

interface ClassRating {
  name: string;
  rating: number;
  feedback: string | null;
  rated_at: string;
}

interface ClassRatingStats {
  total_ratings: number;
  avg_rating: number | null;
  five_star: number;
  four_star: number;
  three_star: number;
  two_star: number;
  one_star: number;
}

type AdminTab = "classes" | "attendance" | "ratings" | "resources" | "livestreams";

export function AdvancedClassManagement() {
  const [tab, setTab] = useState<AdminTab>("classes");
  const [classes, setClasses] = useState<Class[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Form state for creating/editing class
  const [showForm, setShowForm] = useState(false);
  const [editingClass, setEditingClass] = useState<Class | null>(null);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    starts_at: "",
    duration_minutes: 60,
    max_capacity: 50,
    difficulty_level: "beginner",
    instructor_id: "",
  });

  // Attendance state
  const [selectedClass, setSelectedClass] = useState<Class | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [attendanceStats, setAttendanceStats] = useState<AttendanceStats | null>(null);
  const [classRatings, setClassRatings] = useState<ClassRating[]>([]);
  const [ratingStats, setRatingStats] = useState<ClassRatingStats | null>(null);

  // Fetch classes on mount
  useEffect(() => {
    fetchClasses();
  }, []);

  const fetchClasses = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const response = await fetch(`${API_URL}/api/classes/admin/classes`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json();
        setClasses(data.classes || []);
      } else {
        const data = await response.json() as { error?: string };
        setError(data.error ?? "Failed to fetch classes");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch classes");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const token = localStorage.getItem("authToken");
      const method = editingClass ? "PATCH" : "POST";
      const url = editingClass
        ? `${API_URL}/api/classes/admin/classes/${editingClass.id}`
        : `${API_URL}/api/classes/admin/classes`;

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        credentials: "include",
        body: JSON.stringify({
          ...formData,
          starts_at: new Date(formData.starts_at).toISOString().slice(0, 19).replace("T", " "),
          duration_minutes: parseInt(formData.duration_minutes.toString()),
          max_capacity: parseInt(formData.max_capacity.toString()),
          instructor_id: formData.instructor_id ? parseInt(formData.instructor_id) : null,
          status: "scheduled",
        }),
      });

      if (response.ok) {
        setNotice(editingClass ? "Class updated successfully" : "Class created successfully");
        setFormData({
          title: "",
          description: "",
          starts_at: "",
          duration_minutes: 60,
          max_capacity: 50,
          difficulty_level: "beginner",
          instructor_id: "",
        });
        setEditingClass(null);
        setShowForm(false);
        fetchClasses();
      } else {
        const data = await response.json();
        setError(data.error || "Failed to save class");
      }
    } catch (err) {
      setError("An error occurred");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteClass = async (classId: number) => {
    if (!window.confirm("Are you sure you want to delete this class?")) return;

    setBusy(true);
    setError("");

    try {
      const token = localStorage.getItem("authToken");
      const response = await fetch(`${API_URL}/api/classes/admin/classes/${classId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
      });

      if (response.ok) {
        setNotice("Class deleted successfully");
        fetchClasses();
      } else {
        setError("Failed to delete class");
      }
    } catch (err) {
      setError("An error occurred");
    } finally {
      setBusy(false);
    }
  };

  const handleViewAttendance = async (classItem: Class) => {
    setSelectedClass(classItem);
    setLoading(true);

    try {
      const token = localStorage.getItem("authToken");
      const response = await fetch(`${API_URL}/api/classes/admin/${classItem.id}/attendance`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json();
        setAttendance(data.attendance || []);
        setAttendanceStats(data.stats ?? null);
        setTab("attendance");
      } else {
        const data = await response.json() as { error?: string };
        setError(data.error ?? "Failed to fetch attendance");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch attendance");
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAttendance = async (userId: number, status: string) => {
    if (!selectedClass) return;
    setBusy(true);
    setError("");

    try {
      const token = localStorage.getItem("authToken");
      const response = await fetch(`${API_URL}/api/classes/admin/${selectedClass.id}/attendance`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        credentials: "include",
        body: JSON.stringify({ user_id: userId, attendance_status: status }),
      });

      if (response.ok) {
        setNotice("Attendance updated");
        await handleViewAttendance(selectedClass);
      } else {
        const data = await response.json() as { error?: string };
        setError(data.error ?? "Failed to update attendance");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update attendance");
    } finally {
      setBusy(false);
    }
  };

  const handleViewRatings = async (classItem: Class) => {
    setSelectedClass(classItem);
    setClassRatings([]);
    setRatingStats(null);
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/classes/${classItem.id}/ratings`, {
        credentials: "include",
      });
      const data = await response.json() as {
        ratings?: ClassRating[];
        stats?: ClassRatingStats;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "Could not load class ratings.");
      setClassRatings(data.ratings ?? []);
      setRatingStats(data.stats ?? null);
      setTab("ratings");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load class ratings.");
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const toDateTimeLocal = (dateString: string) => {
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return dateString.slice(0, 16).replace(" ", "T");
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return localDate.toISOString().slice(0, 16);
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "scheduled":
        return "#2196F3";
      case "in_progress":
        return "#4CAF50";
      case "completed":
        return "#9E9E9E";
      case "cancelled":
        return "#F44336";
      default:
        return "#666";
    }
  };

  const getDifficultyBg = (level?: string) => {
    switch (level) {
      case "beginner":
        return "#4CAF5020";
      case "intermediate":
        return "#2196F320";
      case "advanced":
        return "#FF980020";
      case "professional":
        return "#9C27B020";
      default:
        return "#66666620";
    }
  };

  if (loading && classes.length === 0) {
    return (
      <div style={{ padding: "40px", textAlign: "center", color: "#999" }}>
        <div style={{ fontSize: "18px", fontWeight: "600" }}>Loading classes...</div>
      </div>
    );
  }

  return (
    <div className="admin-class-management">
      {/* Tabs */}
      <div className="admin-class-tabs" role="tablist" aria-label="Class management sections">
        {(["classes", "attendance", "ratings", "resources", "livestreams"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`admin-class-tab ${tab === t ? "active" : ""}`}
            type="button"
            role="tab"
            aria-selected={tab === t}
          >
            {t === "classes" && "📚 All Classes"}
            {t === "attendance" && "✓ Attendance"}
            {t === "ratings" && "⭐ Ratings"}
            {t === "resources" && "📥 Resources"}
            {t === "livestreams" && "🎥 Livestreams"}
          </button>
        ))}
      </div>

      {/* Messages */}
      {error && <p style={{ padding: "12px 16px", background: "#F4433620", color: "#F44336", borderRadius: "6px", marginBottom: "16px" }}>{error}</p>}
      {notice && <p style={{ padding: "12px 16px", background: "#4CAF5020", color: "#4CAF50", borderRadius: "6px", marginBottom: "16px" }}>{notice}</p>}

      {/* Classes Tab */}
      {tab === "classes" && (
        <div>
          <button
            onClick={() => {
              setEditingClass(null);
              setFormData({
                title: "",
                description: "",
                starts_at: "",
                duration_minutes: 60,
                max_capacity: 50,
                difficulty_level: "beginner",
                instructor_id: "",
              });
              setShowForm(!showForm);
            }}
            style={{
              padding: "12px 20px",
              background: "#d4a574",
              color: "#000",
              border: "none",
              borderRadius: "6px",
              fontSize: "13px",
              fontWeight: "700",
              cursor: "pointer",
              marginBottom: "24px",
              textTransform: "uppercase",
            }}
          >
            {showForm ? "Cancel" : "+ New Class"}
          </button>

          {/* Create/Edit Form */}
          {showForm && (
            <div style={{ background: "#0a0a0a", border: "2px solid #222", borderRadius: "12px", padding: "24px", marginBottom: "24px" }}>
              <h3 style={{ fontSize: "18px", fontWeight: "800", color: "#fff", marginBottom: "16px" }}>
                {editingClass ? "Edit Class" : "Create New Class"}
              </h3>
              <form onSubmit={handleCreateClass} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: "16px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <span style={{ fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase" }}>Title</span>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={160}
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    style={{
                      padding: "10px 12px",
                      background: "#050505",
                      border: "2px solid #222",
                      borderRadius: "6px",
                      color: "#fff",
                      fontSize: "13px",
                    }}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <span style={{ fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase" }}>Start Date & Time</span>
                  <input
                    type="datetime-local"
                    required
                    value={formData.starts_at}
                    onChange={(e) => setFormData({ ...formData, starts_at: e.target.value })}
                    style={{
                      padding: "10px 12px",
                      background: "#050505",
                      border: "2px solid #222",
                      borderRadius: "6px",
                      color: "#fff",
                      fontSize: "13px",
                    }}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <span style={{ fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase" }}>Duration (minutes)</span>
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={formData.duration_minutes}
                    onChange={(e) => setFormData({ ...formData, duration_minutes: parseInt(e.target.value) })}
                    style={{
                      padding: "10px 12px",
                      background: "#050505",
                      border: "2px solid #222",
                      borderRadius: "6px",
                      color: "#fff",
                      fontSize: "13px",
                    }}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <span style={{ fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase" }}>Max Capacity</span>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={formData.max_capacity}
                    onChange={(e) => setFormData({ ...formData, max_capacity: parseInt(e.target.value) })}
                    style={{
                      padding: "10px 12px",
                      background: "#050505",
                      border: "2px solid #222",
                      borderRadius: "6px",
                      color: "#fff",
                      fontSize: "13px",
                    }}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <span style={{ fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase" }}>Difficulty</span>
                  <select
                    value={formData.difficulty_level}
                    onChange={(e) => setFormData({ ...formData, difficulty_level: e.target.value })}
                    style={{
                      padding: "10px 12px",
                      background: "#050505",
                      border: "2px solid #222",
                      borderRadius: "6px",
                      color: "#fff",
                      fontSize: "13px",
                    }}
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                    <option value="professional">Professional</option>
                  </select>
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "6px", gridColumn: "1 / -1" }}>
                  <span style={{ fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase" }}>Description</span>
                  <textarea
                    required
                    minLength={10}
                    maxLength={5000}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    rows={4}
                    style={{
                      padding: "10px 12px",
                      background: "#050505",
                      border: "2px solid #222",
                      borderRadius: "6px",
                      color: "#fff",
                      fontSize: "13px",
                      fontFamily: "inherit",
                    }}
                  />
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  style={{
                    gridColumn: "1 / -1",
                    padding: "12px 20px",
                    background: "#d4a574",
                    color: "#000",
                    border: "none",
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: "700",
                    cursor: "pointer",
                    textTransform: "uppercase",
                    opacity: busy ? 0.6 : 1,
                  }}
                >
                  {editingClass ? "Update Class" : "Create Class"}
                </button>
              </form>
            </div>
          )}

          {/* Classes List */}
          <div style={{ display: "grid", gap: "16px" }}>
            {classes.map((classItem) => (
              <div key={classItem.id} style={{ background: "#0a0a0a", border: "2px solid #222", borderRadius: "12px", padding: "20px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", marginBottom: "12px" }}>
                  <div>
                    <h4 style={{ fontSize: "16px", fontWeight: "800", color: "#fff", marginBottom: "6px" }}>{classItem.title}</h4>
                    <p style={{ fontSize: "13px", color: "#999", marginBottom: "8px" }}>{classItem.description.substring(0, 80)}...</p>
                    <div style={{ display: "flex", gap: "16px", fontSize: "12px", color: "#ccc", marginBottom: "8px" }}>
                      <span>📅 {formatDate(classItem.starts_at)}</span>
                      <span>🕐 {formatTime(classItem.starts_at)}</span>
                      <span>⏱️ {classItem.duration_minutes} min</span>
                    </div>
                  </div>
                  <div
                    style={{
                      padding: "6px 12px",
                      background: getDifficultyBg(classItem.difficulty_level),
                      border: `2px solid ${getStatusColor(classItem.status)}`,
                      borderRadius: "6px",
                      fontSize: "11px",
                      fontWeight: "700",
                      color: getStatusColor(classItem.status),
                      textTransform: "uppercase",
                    }}
                  >
                    {classItem.status}
                  </div>
                </div>

                <div style={{ display: "flex", gap: "8px", marginTop: "16px" }}>
                  <button
                    onClick={() => {
                      setSelectedClass(classItem);
                      setTab("resources");
                    }}
                    style={{
                      padding: "10px 12px",
                      background: "#4CAF50",
                      color: "#fff",
                      border: "none",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: "pointer",
                      textTransform: "uppercase",
                    }}
                  >
                    Manage Resources
                  </button>
                  <button
                    onClick={() => {
                      setSelectedClass(classItem);
                      setTab("livestreams");
                    }}
                    style={{
                      padding: "10px 12px",
                      background: "#9C27B0",
                      color: "#fff",
                      border: "none",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: "pointer",
                      textTransform: "uppercase",
                    }}
                  >
                    Schedule Livestream
                  </button>
                  <button
                    onClick={() => handleViewAttendance(classItem)}
                    style={{
                      flex: 1,
                      padding: "10px 12px",
                      background: "#2196F3",
                      color: "#fff",
                      border: "none",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: "pointer",
                      textTransform: "uppercase",
                    }}
                  >
                    View Attendance
                  </button>
                  <button
                    onClick={() => {
                      setEditingClass(classItem);
                      setFormData({
                        title: classItem.title,
                        description: classItem.description,
                        starts_at: toDateTimeLocal(classItem.starts_at),
                        duration_minutes: classItem.duration_minutes,
                        max_capacity: classItem.max_capacity || 50,
                        difficulty_level: classItem.difficulty_level || "beginner",
                        instructor_id: classItem.instructor_id?.toString() || "",
                      });
                      setShowForm(true);
                    }}
                    style={{
                      padding: "10px 12px",
                      background: "#FF9800",
                      color: "#000",
                      border: "none",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: "pointer",
                      textTransform: "uppercase",
                    }}
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDeleteClass(classItem.id)}
                    disabled={busy}
                    style={{
                      padding: "10px 12px",
                      background: "#F44336",
                      color: "#fff",
                      border: "none",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: "pointer",
                      textTransform: "uppercase",
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "attendance" && !selectedClass && (
        <div className="admin-empty-state">
          <span aria-hidden="true">✓</span>
          <h2>Select a class to review attendance</h2>
          <p>Open All Classes and choose View Attendance on a class.</p>
          <button className="primary-button" type="button" onClick={() => setTab("classes")}>View classes</button>
        </div>
      )}

      {/* Attendance Tab */}
      {tab === "attendance" && selectedClass && (
        <div>
          <h3 style={{ fontSize: "18px", fontWeight: "800", color: "#fff", marginBottom: "16px" }}>
            📋 {selectedClass.title} - Attendance
          </h3>

          {/* Attendance Stats */}
          {attendanceStats && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "12px", marginBottom: "24px" }}>
              {[
                { label: "Total Enrolled", value: attendanceStats.total_enrolled || 0, color: "#2196F3" },
                { label: "Attended", value: attendanceStats.attended || 0, color: "#4CAF50" },
                { label: "Missed", value: attendanceStats.missed || 0, color: "#FF9800" },
                { label: "Excused", value: attendanceStats.excused || 0, color: "#9C27B0" },
              ].map((stat) => (
                <div key={stat.label} style={{ background: "#0a0a0a", border: "2px solid #222", borderRadius: "8px", padding: "12px", textAlign: "center" }}>
                  <div style={{ fontSize: "24px", fontWeight: "900", color: stat.color, marginBottom: "4px" }}>{stat.value}</div>
                  <div style={{ fontSize: "11px", fontWeight: "700", color: "#999", textTransform: "uppercase" }}>{stat.label}</div>
                </div>
              ))}
            </div>
          )}

          {/* Attendance Records */}
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #222" }}>
                  <th style={{ padding: "12px", textAlign: "left", fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase" }}>Name</th>
                  <th style={{ padding: "12px", textAlign: "left", fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase" }}>Email</th>
                  <th style={{ padding: "12px", textAlign: "left", fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase" }}>Status</th>
                  <th style={{ padding: "12px", textAlign: "left", fontSize: "12px", fontWeight: "700", color: "#d4a574", textTransform: "uppercase" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {attendance.length === 0 && (
                  <tr><td colSpan={4} className="admin-class-empty-row">No student registrations for this class yet.</td></tr>
                )}
                {attendance.map((record) => (
                  <tr key={record.id} style={{ borderBottom: "1px solid #222" }}>
                    <td style={{ padding: "12px", fontSize: "13px", color: "#fff" }}>{record.name}</td>
                    <td style={{ padding: "12px", fontSize: "13px", color: "#999" }}>{record.email}</td>
                    <td style={{ padding: "12px" }}>
                      <select
                        value={record.attendance_status}
                        onChange={(e) => handleMarkAttendance(record.user_id, e.target.value)}
                        disabled={busy}
                        style={{
                          padding: "6px 8px",
                          background: "#050505",
                          border: "2px solid #222",
                          borderRadius: "4px",
                          color: "#fff",
                          fontSize: "12px",
                          fontWeight: "700",
                          cursor: "pointer",
                        }}
                      >
                        <option value="registered">Registered</option>
                        <option value="attended">Attended</option>
                        <option value="missed">Missed</option>
                        <option value="excused">Excused</option>
                      </select>
                    </td>
                    <td style={{ padding: "12px" }}>
                      <button
                        onClick={() => setSelectedClass(null)}
                        style={{
                          padding: "6px 12px",
                          background: "transparent",
                          border: "2px solid #666",
                          borderRadius: "4px",
                          color: "#999",
                          fontSize: "11px",
                          fontWeight: "700",
                          cursor: "pointer",
                          textTransform: "uppercase",
                        }}
                      >
                        Done
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Ratings Tab */}
      {tab === "ratings" && (
        <div className="admin-rating-panel">
          <div className="admin-rating-controls">
            <label>
              <span>Select class</span>
              <select
                value={selectedClass?.id ?? ""}
                onChange={(event) => {
                  const classItem = classes.find((item) => item.id === Number(event.target.value)) ?? null;
                  setSelectedClass(classItem);
                  setClassRatings([]);
                  setRatingStats(null);
                }}
              >
                <option value="">Choose a class</option>
                {classes.map((classItem) => <option key={classItem.id} value={classItem.id}>{classItem.title}</option>)}
              </select>
            </label>
            <button type="button" className="primary-button" disabled={!selectedClass || loading} onClick={() => selectedClass && void handleViewRatings(selectedClass)}>
              {loading ? "Loading…" : "Load ratings"}
            </button>
          </div>
          {ratingStats && (
            <div className="admin-rating-summary">
              <strong>{ratingStats.avg_rating ?? "—"} <span>★ average</span></strong>
              <span>{ratingStats.total_ratings} ratings</span>
              <span>{ratingStats.five_star ?? 0} five-star reviews</span>
            </div>
          )}
          {classRatings.length > 0 ? (
            <div className="admin-rating-list">
              {classRatings.map((rating, index) => (
                <article key={`${rating.rated_at}-${index}`}>
                  <div><strong>{rating.name}</strong><span>{new Date(rating.rated_at).toLocaleDateString()}</span></div>
                  <div className="admin-rating-stars" aria-label={`${rating.rating} out of 5 stars`}>{"★".repeat(rating.rating)}{"☆".repeat(5 - rating.rating)}</div>
                  <p>{rating.feedback || "No written feedback."}</p>
                </article>
              ))}
            </div>
          ) : selectedClass && ratingStats ? (
            <div className="admin-empty-state"><h2>No ratings yet</h2><p>Ratings for this class will appear here after students submit them.</p></div>
          ) : null}
        </div>
      )}

      {/* Resources Tab */}
      {tab === "resources" && selectedClass ? (
        <ClassResourcesLivestream classId={selectedClass.id} className={selectedClass.title} />
      ) : tab === "resources" ? (
        <div style={{ padding: "40px", textAlign: "center", background: "#0a0a0a", borderRadius: "12px", border: "2px solid #222", color: "#999" }}>
          <div style={{ fontSize: "48px", marginBottom: "16px" }}>📥</div>
          <div style={{ fontSize: "16px", fontWeight: "600" }}>Class Resources</div>
          <p style={{ fontSize: "14px", marginTop: "8px", color: "#666" }}>Select a class from the Classes tab to manage resources</p>
        </div>
      ) : null}

      {/* Livestreams Tab */}
      {tab === "livestreams" && selectedClass ? (
        <div>
          <ClassResourcesLivestream classId={selectedClass.id} className={selectedClass.title} />
        </div>
      ) : tab === "livestreams" ? (
        <div style={{ padding: "40px", textAlign: "center", background: "#0a0a0a", borderRadius: "12px", border: "2px solid #222", color: "#999" }}>
          <div style={{ fontSize: "48px", marginBottom: "16px" }}>🎥</div>
          <div style={{ fontSize: "16px", fontWeight: "600" }}>Livestream Scheduling</div>
          <p style={{ fontSize: "14px", marginTop: "8px", color: "#666" }}>Select a class from the Classes tab to schedule livestreams</p>
        </div>
      ) : null}
    </div>
  );
}
