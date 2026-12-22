import { useEffect, useState } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

interface StudentProgress {
  user_id: number;
  user_name: string;
  user_email: string;
  progress_percent: number;
  enrollment_status: "active" | "suspended" | "completed" | "dropped";
  lessons_completed: number;
  total_lessons: number;
  quiz_average: number;
  assignment_average: number;
  last_activity?: string;
  certificate_earned: boolean;
}

interface CourseStats {
  total_students: number;
  active_students: number;
  completed_students: number;
  average_progress: number;
  average_quiz_score: number;
  average_assignment_score: number;
}

interface FilterType {
  id: "all" | "active" | "completed" | "overdue";
  label: string;
  icon: string;
}

const FILTERS: FilterType[] = [
  { id: "all", label: "All Students", icon: "👥" },
  { id: "active", label: "Active", icon: "✓" },
  { id: "completed", label: "Completed", icon: "🎓" },
  { id: "overdue", label: "Overdue Assignments", icon: "⏰" },
];

export function ProgressTracking({ courseId }: { courseId?: number }) {
  const [activeFilter, setActiveFilter] = useState<"all" | "active" | "completed" | "overdue">("all");
  const [students, setStudents] = useState<StudentProgress[]>([]);
  const [courseStats, setCourseStats] = useState<CourseStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"progress" | "name" | "email">("progress");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Detail modal
  const [showDetail, setShowDetail] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<StudentProgress | null>(null);

  // Load progress data
  useEffect(() => {
    loadProgressData();
  }, [activeFilter, courseId]);

  const loadProgressData = async () => {
    setLoading(true);
    try {
      let url = `${API_URL}/api/admin-enrollments`;
      if (courseId) {
        url = `${API_URL}/api/admin-enrollments/course/${courseId}`;
      }

      const response = await fetch(url, {
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json();
        const enrollments = data.enrollments || [];

        // Transform enrollments to student progress
        const progressData: StudentProgress[] = enrollments.map((e: any) => ({
          user_id: e.user_id,
          user_name: e.user_name || "Unknown",
          user_email: e.user_email || "No email",
          progress_percent: e.progress_percent || 0,
          enrollment_status: e.enrollment_status,
          lessons_completed: Math.floor((e.progress_percent || 0) * (e.total_lessons || 10) / 100),
          total_lessons: e.total_lessons || 10,
          quiz_average: e.quiz_average || 0,
          assignment_average: e.assignment_average || 0,
          last_activity: e.last_activity,
          certificate_earned: e.certificate_earned || false,
        }));

        // Filter based on active filter
        let filtered = progressData;
        if (activeFilter === "active") {
          filtered = progressData.filter((s) => s.enrollment_status === "active");
        } else if (activeFilter === "completed") {
          filtered = progressData.filter((s) => s.enrollment_status === "completed");
        } else if (activeFilter === "overdue") {
          // This would need endpoint for overdue assignments
          filtered = progressData.filter((s) => s.progress_percent < 100 && s.enrollment_status === "active");
        }

        // Apply search
        if (search) {
          filtered = filtered.filter(
            (s) =>
              s.user_name.toLowerCase().includes(search.toLowerCase()) ||
              s.user_email.toLowerCase().includes(search.toLowerCase())
          );
        }

        // Apply sort
        filtered.sort((a, b) => {
          let compareValue = 0;
          if (sortBy === "progress") {
            compareValue = a.progress_percent - b.progress_percent;
          } else if (sortBy === "name") {
            compareValue = a.user_name.localeCompare(b.user_name);
          } else if (sortBy === "email") {
            compareValue = a.user_email.localeCompare(b.user_email);
          }
          return sortOrder === "asc" ? compareValue : -compareValue;
        });

        setStudents(filtered);

        // Calculate stats
        const stats: CourseStats = {
          total_students: progressData.length,
          active_students: progressData.filter((s) => s.enrollment_status === "active").length,
          completed_students: progressData.filter((s) => s.enrollment_status === "completed").length,
          average_progress:
            progressData.length > 0
              ? Math.round(
                  progressData.reduce((sum, s) => sum + s.progress_percent, 0) /
                    progressData.length
                )
              : 0,
          average_quiz_score:
            progressData.filter((s) => s.quiz_average > 0).length > 0
              ? Math.round(
                  progressData.reduce((sum, s) => sum + (s.quiz_average || 0), 0) /
                    progressData.filter((s) => s.quiz_average > 0).length
                )
              : 0,
          average_assignment_score:
            progressData.filter((s) => s.assignment_average > 0).length > 0
              ? Math.round(
                  progressData.reduce((sum, s) => sum + (s.assignment_average || 0), 0) /
                    progressData.filter((s) => s.assignment_average > 0).length
                )
              : 0,
        };

        setCourseStats(stats);
      }
    } catch (error) {
      console.error("Failed to load progress data:", error);
      showMessage("❌ Failed to load progress data");
    } finally {
      setLoading(false);
    }
  };

  const showMessage = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(""), 3000);
  };

  const handleViewDetails = (student: StudentProgress) => {
    setSelectedStudent(student);
    setShowDetail(true);
  };

  const getProgressColor = (progress: number) => {
    if (progress >= 80) return "#2e7d32";
    if (progress >= 50) return "#f57c00";
    return "#d32f2f";
  };

  const getProgressLabel = (progress: number) => {
    if (progress >= 100) return "Completed";
    if (progress >= 80) return "On Track";
    if (progress >= 50) return "In Progress";
    return "Behind";
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return "No activity";
    return new Date(dateString).toLocaleDateString();
  };

  return (
    <div style={{ padding: "20px" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "24px",
        }}
      >
        <h2 style={{ margin: 0 }}>📊 Progress Tracking</h2>
      </div>

      {/* Stats Cards */}
      {courseStats && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: "16px",
            marginBottom: "24px",
          }}
        >
          {/* Total Students */}
          <div
            style={{
              background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
              color: "white",
              padding: "16px",
              borderRadius: "12px",
              boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
            }}
          >
            <div style={{ fontSize: "12px", opacity: 0.9 }}>Total Students</div>
            <div style={{ fontSize: "28px", fontWeight: "700", marginTop: "8px" }}>
              {courseStats.total_students}
            </div>
          </div>

          {/* Active Students */}
          <div
            style={{
              background: "linear-gradient(135deg, #6bb998 0%, #52a876 100%)",
              color: "white",
              padding: "16px",
              borderRadius: "12px",
              boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
            }}
          >
            <div style={{ fontSize: "12px", opacity: 0.9 }}>Active Students</div>
            <div style={{ fontSize: "28px", fontWeight: "700", marginTop: "8px" }}>
              {courseStats.active_students}
            </div>
          </div>

          {/* Completed */}
          <div
            style={{
              background: "linear-gradient(135deg, #42a5f5 0%, #1e88e5 100%)",
              color: "white",
              padding: "16px",
              borderRadius: "12px",
              boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
            }}
          >
            <div style={{ fontSize: "12px", opacity: 0.9 }}>Completed</div>
            <div style={{ fontSize: "28px", fontWeight: "700", marginTop: "8px" }}>
              {courseStats.completed_students}
            </div>
          </div>

          {/* Average Progress */}
          <div
            style={{
              background: "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)",
              color: "white",
              padding: "16px",
              borderRadius: "12px",
              boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
            }}
          >
            <div style={{ fontSize: "12px", opacity: 0.9 }}>Avg Progress</div>
            <div style={{ fontSize: "28px", fontWeight: "700", marginTop: "8px" }}>
              {courseStats.average_progress}%
            </div>
          </div>

          {/* Average Quiz Score */}
          <div
            style={{
              background: "linear-gradient(135deg, #ec4899 0%, #db2777 100%)",
              color: "white",
              padding: "16px",
              borderRadius: "12px",
              boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
            }}
          >
            <div style={{ fontSize: "12px", opacity: 0.9 }}>Avg Quiz Score</div>
            <div style={{ fontSize: "28px", fontWeight: "700", marginTop: "8px" }}>
              {courseStats.average_quiz_score}%
            </div>
          </div>

          {/* Average Assignment Score */}
          <div
            style={{
              background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
              color: "white",
              padding: "16px",
              borderRadius: "12px",
              boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
            }}
          >
            <div style={{ fontSize: "12px", opacity: 0.9 }}>Avg Assignment</div>
            <div style={{ fontSize: "28px", fontWeight: "700", marginTop: "8px" }}>
              {courseStats.average_assignment_score}%
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div
        style={{
          display: "flex",
          gap: "12px",
          marginBottom: "20px",
          borderBottom: "1px solid #e0e0e0",
          overflowX: "auto",
          paddingBottom: "12px",
        }}
      >
        {FILTERS.map((filter) => (
          <button
            key={filter.id}
            onClick={() => setActiveFilter(filter.id)}
            style={{
              padding: "10px 16px",
              background: activeFilter === filter.id ? "#6bb998" : "transparent",
              color: activeFilter === filter.id ? "white" : "#666",
              border: "none",
              borderRadius: "6px",
              fontSize: "13px",
              fontWeight: "600",
              cursor: "pointer",
              whiteSpace: "nowrap",
              transition: "all 0.3s",
            }}
          >
            {filter.icon} {filter.label}
          </button>
        ))}
      </div>

      {/* Search and Sort */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: "12px",
          marginBottom: "20px",
        }}
      >
        {/* Search */}
        <div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: "100%",
              padding: "10px 12px",
              border: "1px solid #ddd",
              borderRadius: "6px",
              fontSize: "14px",
              boxSizing: "border-box",
            }}
            placeholder="Search by name or email..."
          />
        </div>

        {/* Sort By */}
        <div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "progress" | "name" | "email")}
            style={{
              width: "100%",
              padding: "10px 12px",
              border: "1px solid #ddd",
              borderRadius: "6px",
              fontSize: "14px",
              boxSizing: "border-box",
            }}
          >
            <option value="progress">Sort by Progress</option>
            <option value="name">Sort by Name</option>
            <option value="email">Sort by Email</option>
          </select>
        </div>

        {/* Sort Order */}
        <div>
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as "asc" | "desc")}
            style={{
              width: "100%",
              padding: "10px 12px",
              border: "1px solid #ddd",
              borderRadius: "6px",
              fontSize: "14px",
              boxSizing: "border-box",
            }}
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </div>
      </div>

      {/* Message */}
      {message && (
        <div
          style={{
            padding: "12px 16px",
            background: message.includes("❌") ? "#ffebee" : "#e8f5e9",
            color: message.includes("❌") ? "#d32f2f" : "#2e7d32",
            borderRadius: "8px",
            marginBottom: "16px",
            fontSize: "14px",
          }}
        >
          {message}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div style={{ textAlign: "center", padding: "40px", color: "#999" }}>
          Loading progress data...
        </div>
      )}

      {/* Students Table */}
      {!loading && (
        <div>
          {students.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "40px",
                color: "#999",
                background: "#f9f9f9",
                borderRadius: "8px",
              }}
            >
              No students in this filter
            </div>
          ) : (
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "14px",
              }}
            >
              <thead>
                <tr
                  style={{
                    background: "#f5f5f5",
                    borderBottom: "1px solid #e0e0e0",
                  }}
                >
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "left",
                      fontWeight: "600",
                    }}
                  >
                    Student Name
                  </th>
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "left",
                      fontWeight: "600",
                    }}
                  >
                    Email
                  </th>
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "center",
                      fontWeight: "600",
                    }}
                  >
                    Progress
                  </th>
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "center",
                      fontWeight: "600",
                    }}
                  >
                    Lessons
                  </th>
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "center",
                      fontWeight: "600",
                    }}
                  >
                    Quiz Avg
                  </th>
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "center",
                      fontWeight: "600",
                    }}
                  >
                    Assignment Avg
                  </th>
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "left",
                      fontWeight: "600",
                    }}
                  >
                    Last Activity
                  </th>
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "right",
                      fontWeight: "600",
                    }}
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => (
                  <tr
                    key={student.user_id}
                    style={{ borderBottom: "1px solid #e0e0e0" }}
                  >
                    <td style={{ padding: "12px 16px" }}>
                      <strong>{student.user_name}</strong>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <span style={{ fontSize: "13px", color: "#666" }}>
                        {student.user_email}
                      </span>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "center" }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "8px",
                        }}
                      >
                        <div
                          style={{
                            width: "50px",
                            height: "6px",
                            background: "#e0e0e0",
                            borderRadius: "3px",
                            overflow: "hidden",
                          }}
                        >
                          <div
                            style={{
                              width: `${student.progress_percent}%`,
                              height: "100%",
                              background: getProgressColor(student.progress_percent),
                              transition: "width 0.3s",
                            }}
                          />
                        </div>
                        <span
                          style={{
                            fontSize: "12px",
                            fontWeight: "600",
                            color: getProgressColor(student.progress_percent),
                            minWidth: "35px",
                            textAlign: "right",
                          }}
                        >
                          {student.progress_percent}%
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: "11px",
                          color: "#999",
                          marginTop: "2px",
                        }}
                      >
                        {getProgressLabel(student.progress_percent)}
                      </div>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "center" }}>
                      <span
                        style={{
                          display: "inline-block",
                          background: "#e3f2fd",
                          color: "#1976d2",
                          padding: "4px 8px",
                          borderRadius: "4px",
                          fontSize: "12px",
                          fontWeight: "600",
                        }}
                      >
                        {student.lessons_completed}/{student.total_lessons}
                      </span>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "center" }}>
                      {student.quiz_average > 0 ? (
                        <span
                          style={{
                            display: "inline-block",
                            background: student.quiz_average >= 70 ? "#e8f5e9" : "#fff3e0",
                            color: student.quiz_average >= 70 ? "#2e7d32" : "#f57c00",
                            padding: "4px 8px",
                            borderRadius: "4px",
                            fontSize: "12px",
                            fontWeight: "600",
                          }}
                        >
                          {student.quiz_average.toFixed(1)}%
                        </span>
                      ) : (
                        <span style={{ fontSize: "12px", color: "#999" }}>N/A</span>
                      )}
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "center" }}>
                      {student.assignment_average > 0 ? (
                        <span
                          style={{
                            display: "inline-block",
                            background: student.assignment_average >= 70 ? "#e8f5e9" : "#fff3e0",
                            color: student.assignment_average >= 70 ? "#2e7d32" : "#f57c00",
                            padding: "4px 8px",
                            borderRadius: "4px",
                            fontSize: "12px",
                            fontWeight: "600",
                          }}
                        >
                          {student.assignment_average.toFixed(1)}%
                        </span>
                      ) : (
                        <span style={{ fontSize: "12px", color: "#999" }}>N/A</span>
                      )}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <span style={{ fontSize: "12px", color: "#999" }}>
                        {formatDate(student.last_activity)}
                      </span>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <button
                        onClick={() => handleViewDetails(student)}
                        style={{
                          padding: "6px 12px",
                          background: "#e3f2fd",
                          color: "#1976d2",
                          border: "none",
                          borderRadius: "4px",
                          fontSize: "12px",
                          fontWeight: "600",
                          cursor: "pointer",
                        }}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Student Detail Modal */}
      {showDetail && selectedStudent && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={() => setShowDetail(false)}
        >
          <div
            style={{
              background: "white",
              borderRadius: "12px",
              padding: "24px",
              maxWidth: "600px",
              maxHeight: "80vh",
              overflow: "auto",
              width: "90%",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ marginTop: 0 }}>👤 {selectedStudent.user_name}</h3>

            {/* Student Info */}
            <div
              style={{
                background: "#f9f9f9",
                padding: "16px",
                borderRadius: "8px",
                marginBottom: "16px",
              }}
            >
              <div style={{ marginBottom: "12px" }}>
                <strong>Email:</strong> {selectedStudent.user_email}
              </div>
              <div style={{ marginBottom: "12px" }}>
                <strong>Status:</strong>{" "}
                <span
                  style={{
                    display: "inline-block",
                    background: selectedStudent.enrollment_status === "completed" ? "#e8f5e9" : "#e3f2fd",
                    color: selectedStudent.enrollment_status === "completed" ? "#2e7d32" : "#1976d2",
                    padding: "4px 12px",
                    borderRadius: "20px",
                    fontSize: "12px",
                    fontWeight: "600",
                    marginLeft: "8px",
                  }}
                >
                  {selectedStudent.enrollment_status}
                </span>
              </div>
              <div>
                <strong>Certificate:</strong>{" "}
                <span
                  style={{
                    display: "inline-block",
                    background: selectedStudent.certificate_earned ? "#e8f5e9" : "#fff3e0",
                    color: selectedStudent.certificate_earned ? "#2e7d32" : "#f57c00",
                    padding: "4px 12px",
                    borderRadius: "20px",
                    fontSize: "12px",
                    fontWeight: "600",
                    marginLeft: "8px",
                  }}
                >
                  {selectedStudent.certificate_earned ? "✓ Earned" : "Not Yet"}
                </span>
              </div>
            </div>

            {/* Progress Section */}
            <div
              style={{
                background: "#f9f9f9",
                padding: "16px",
                borderRadius: "8px",
                marginBottom: "16px",
              }}
            >
              <h4 style={{ marginTop: 0 }}>📚 Progress</h4>

              {/* Overall Progress */}
              <div style={{ marginBottom: "16px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "8px",
                  }}
                >
                  <strong>Overall Progress</strong>
                  <span style={{ color: "#666", fontSize: "14px" }}>
                    {selectedStudent.progress_percent}%
                  </span>
                </div>
                <div
                  style={{
                    width: "100%",
                    height: "10px",
                    background: "#e0e0e0",
                    borderRadius: "5px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${selectedStudent.progress_percent}%`,
                      height: "100%",
                      background: getProgressColor(selectedStudent.progress_percent),
                    }}
                  />
                </div>
              </div>

              {/* Lessons */}
              <div style={{ marginBottom: "12px" }}>
                <strong>Lessons Completed:</strong>{" "}
                <span style={{ color: "#666" }}>
                  {selectedStudent.lessons_completed}/{selectedStudent.total_lessons}
                </span>
              </div>

              {/* Quiz Average */}
              <div style={{ marginBottom: "12px" }}>
                <strong>Quiz Average:</strong>{" "}
                {selectedStudent.quiz_average > 0 ? (
                  <span
                    style={{
                      color:
                        selectedStudent.quiz_average >= 70
                          ? "#2e7d32"
                          : selectedStudent.quiz_average >= 50
                          ? "#f57c00"
                          : "#d32f2f",
                    }}
                  >
                    {selectedStudent.quiz_average.toFixed(1)}%
                  </span>
                ) : (
                  <span style={{ color: "#999" }}>No quizzes completed</span>
                )}
              </div>

              {/* Assignment Average */}
              <div>
                <strong>Assignment Average:</strong>{" "}
                {selectedStudent.assignment_average > 0 ? (
                  <span
                    style={{
                      color:
                        selectedStudent.assignment_average >= 70
                          ? "#2e7d32"
                          : selectedStudent.assignment_average >= 50
                          ? "#f57c00"
                          : "#d32f2f",
                    }}
                  >
                    {selectedStudent.assignment_average.toFixed(1)}%
                  </span>
                ) : (
                  <span style={{ color: "#999" }}>No assignments submitted</span>
                )}
              </div>
            </div>

            {/* Activity Section */}
            <div
              style={{
                background: "#f9f9f9",
                padding: "16px",
                borderRadius: "8px",
                marginBottom: "16px",
              }}
            >
              <h4 style={{ marginTop: 0 }}>📅 Activity</h4>
              <div>
                <strong>Last Activity:</strong>{" "}
                <span style={{ color: "#666" }}>
                  {formatDate(selectedStudent.last_activity)}
                </span>
              </div>
            </div>

            {/* Recommendations */}
            <div
              style={{
                background: "#e3f2fd",
                padding: "16px",
                borderRadius: "8px",
                marginBottom: "16px",
                border: "1px solid #1976d2",
              }}
            >
              <h4 style={{ marginTop: 0, color: "#1976d2" }}>💡 Recommendations</h4>
              {selectedStudent.progress_percent === 0 && (
                <div style={{ fontSize: "14px", color: "#666" }}>
                  ⚠️ Student has not started the course. Consider reaching out to check if there are any issues.
                </div>
              )}
              {selectedStudent.progress_percent > 0 && selectedStudent.progress_percent < 50 && (
                <div style={{ fontSize: "14px", color: "#666" }}>
                  ⚠️ Student is behind schedule. Consider sending a reminder or offering support.
                </div>
              )}
              {selectedStudent.progress_percent >= 50 && selectedStudent.progress_percent < 80 && (
                <div style={{ fontSize: "14px", color: "#666" }}>
                  ✓ Student is progressing well. Encourage them to maintain momentum.
                </div>
              )}
              {selectedStudent.progress_percent >= 80 && selectedStudent.progress_percent < 100 && (
                <div style={{ fontSize: "14px", color: "#666" }}>
                  ✓ Student is almost done! Encourage them to complete the final lessons.
                </div>
              )}
              {selectedStudent.progress_percent === 100 && (
                <div style={{ fontSize: "14px", color: "#666" }}>
                  🎉 Student has completed the course! Consider issuing a certificate.
                </div>
              )}
            </div>

            {/* Close Button */}
            <button
              onClick={() => setShowDetail(false)}
              style={{
                width: "100%",
                padding: "10px",
                background: "#f5f5f5",
                color: "#333",
                border: "1px solid #ddd",
                borderRadius: "8px",
                fontSize: "14px",
                fontWeight: "600",
                cursor: "pointer",
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
