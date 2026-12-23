import { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

interface Course {
  id: number;
  title: string;
  description: string;
  level: "beginner" | "intermediate" | "advanced" | "professional";
  estimated_minutes: number;
  status: "draft" | "published" | "archived";
  price: number;
  currency: "KES" | "USD";
  is_free: boolean;
  category?: string;
  thumbnail_url?: string | null;
  requirements?: string | null;
  learning_outcomes?: string | null;
  is_featured: boolean;
  lessons_count: number;
  students_enrolled: number;
  avg_progress?: number;
  created_at: string;
}

interface CourseFormData {
  title: string;
  description: string;
  level: string;
  estimated_minutes: number;
  price: number;
  currency: "KES" | "USD";
  is_free: boolean;
  category: string;
  thumbnail_url: string;
  requirements: string;
  learning_outcomes: string;
  is_featured: boolean;
}

const INITIAL_FORM: CourseFormData = {
  title: "",
  description: "",
  level: "beginner",
  estimated_minutes: 0,
  price: 0,
  currency: "KES",
  is_free: true,
  category: "",
  thumbnail_url: "",
  requirements: "",
  learning_outcomes: "",
  is_featured: false,
};

interface CoursesManagementProps {
  onSelectCourse?: (courseId: number) => void;
  onCoursesChanged?: (courseId: number) => void;
  onManageLessons?: (courseId: number) => void;
}

export function CoursesManagement({ onSelectCourse, onCoursesChanged, onManageLessons }: CoursesManagementProps) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [formData, setFormData] = useState<CourseFormData>(INITIAL_FORM);
  const [message, setMessage] = useState("");
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [highlightedCourseId, setHighlightedCourseId] = useState<number | null>(null);

  // Load courses
  useEffect(() => {
    loadCourses();
  }, [search, statusFilter]);

  const loadCourses = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.append("search", search);
      if (statusFilter) params.append("status", statusFilter);

      const response = await fetch(`${API_URL}/api/admin-courses?${params}`, {
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json();
        setCourses(data.courses || []);
      }
    } catch (error) {
      console.error("Failed to load courses:", error);
      showMessage("❌ Failed to load courses");
    } finally {
      setLoading(false);
    }
  };

  const showMessage = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(""), 3000);
  };

  const handleCreateNew = () => {
    setEditingCourse(null);
    setFormData(INITIAL_FORM);
    setShowForm(true);
  };

  const handleEdit = (course: Course) => {
    setEditingCourse(course);
    setFormData({
      title: course.title,
      description: course.description,
      level: course.level,
      estimated_minutes: course.estimated_minutes,
      price: course.price,
      currency: course.currency ?? "USD",
      is_free: course.is_free,
      category: course.category || "",
      thumbnail_url: course.thumbnail_url || "",
      requirements: course.requirements || "",
      learning_outcomes: course.learning_outcomes || "",
      is_featured: course.is_featured ?? false,
    });
    setShowForm(true);
  };

  const handleSaveCourse = async () => {
    try {
      if (!formData.title || !formData.description) {
        showMessage("❌ Title and description are required");
        return;
      }

      // Clean up empty strings to undefined/null for optional fields
      const cleanData = {
        ...formData,
        category: formData.category || undefined,
        thumbnail_url: formData.thumbnail_url || undefined,
        requirements: formData.requirements || undefined,
        learning_outcomes: formData.learning_outcomes || undefined,
      };

      const method = editingCourse ? "PATCH" : "POST";
      const url = editingCourse
        ? `${API_URL}/api/admin-courses/${editingCourse.id}`
        : `${API_URL}/api/admin-courses`;

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(cleanData),
      });

      if (response.ok) {
        const savedCourse = await response.json() as { id?: number };
        showMessage(editingCourse
          ? "✅ Course updated"
          : "✅ Course saved as a draft. Add at least one lesson, then publish it to show it in the member dashboard.");
        setShowForm(false);
        if (savedCourse.id) onCoursesChanged?.(savedCourse.id);
        loadCourses();
      } else {
        const errorData = await response.json();
        showMessage(`❌ ${errorData.error || "Failed to save course"}`);
      }
    } catch (error) {
      console.error("Failed to save course:", error);
      showMessage("❌ Error saving course");
    }
  };

  const handlePublish = async (courseId: number) => {
    try {
      const response = await fetch(`${API_URL}/api/admin-courses/${courseId}/publish`, {
        method: "PATCH",
        credentials: "include",
      });

      if (response.ok) {
        showMessage("✅ Course published");
        loadCourses();
      } else {
        const error = await response.json();
        showMessage(`❌ ${error.error || "Failed to publish"}`);
      }
    } catch (error) {
      console.error("Failed to publish:", error);
      showMessage("❌ Error publishing course");
    }
  };

  const handleArchive = async (courseId: number) => {
    try {
      const response = await fetch(`${API_URL}/api/admin-courses/${courseId}/archive`, {
        method: "PATCH",
        credentials: "include",
      });

      if (response.ok) {
        showMessage("✅ Course archived");
        loadCourses();
      } else {
        showMessage("❌ Failed to archive course");
      }
    } catch (error) {
      console.error("Failed to archive:", error);
      showMessage("❌ Error archiving course");
    }
  };

  const handleDelete = async (courseId: number, title: string) => {
    if (!confirm(`Delete course "${title}"? This cannot be undone.`)) return;

    try {
      const response = await fetch(`${API_URL}/api/admin-courses/${courseId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (response.ok) {
        showMessage("✅ Course deleted");
        loadCourses();
      } else {
        showMessage("❌ Failed to delete course");
      }
    } catch (error) {
      console.error("Failed to delete:", error);
      showMessage("❌ Error deleting course");
    }
  };

  const handleSelectCourse = (courseId: number) => {
    setHighlightedCourseId(courseId);
    if (onSelectCourse) {
      onSelectCourse(courseId);
    }
  };

  const getLevelColor = (level: string) => {
    const colors: Record<string, string> = {
      beginner: "#6bb998",
      intermediate: "#b8a768",
      advanced: "#d4af37",
      professional: "#e67e22",
    };
    return colors[level] || "#666";
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, { bg: string; color: string }> = {
      draft: { bg: "#f0f0f0", color: "#666" },
      published: { bg: "#e8f5e9", color: "#2e7d32" },
      archived: { bg: "#f5f5f5", color: "#999" },
    };
    const style = styles[status] || styles.draft;
    return (
      <span
        style={{
          display: "inline-block",
          padding: "4px 12px",
          borderRadius: "20px",
          fontSize: "12px",
          fontWeight: "600",
          backgroundColor: style.bg,
          color: style.color,
          textTransform: "capitalize",
        }}
      >
        {status}
      </span>
    );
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
        <h2 style={{ margin: 0 }}>📚 Course Management</h2>
        <button
          onClick={handleCreateNew}
          style={{
            padding: "10px 20px",
            background: "#6bb998",
            color: "white",
            border: "none",
            borderRadius: "8px",
            cursor: "pointer",
            fontWeight: "600",
          }}
        >
          + Create Course
        </button>
      </div>

      <div
        role="note"
        style={{
          padding: "12px 16px",
          background: "#fff8e1",
          color: "#725b16",
          border: "1px solid #f0df9e",
          borderRadius: "8px",
          marginBottom: "16px",
          fontSize: "13px",
          lineHeight: 1.5,
        }}
      >
        Courses are saved as drafts and stay hidden from members until published. Add at least one lesson, then publish the course to list it in the user dashboard.
      </div>

      {/* Message */}
      {message && (
        <div
          style={{
            padding: "12px 16px",
            background: "#e8f5e9",
            color: "#2e7d32",
            borderRadius: "8px",
            marginBottom: "16px",
            fontSize: "14px",
          }}
        >
          {message}
        </div>
      )}

      {/* Filters */}
      <div
        style={{
          display: "flex",
          gap: "12px",
          marginBottom: "20px",
          flexWrap: "wrap",
        }}
      >
        <input
          type="text"
          placeholder="Search courses..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            padding: "10px 12px",
            border: "1px solid #ddd",
            borderRadius: "6px",
            fontSize: "14px",
            flex: 1,
            minWidth: "200px",
          }}
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            padding: "10px 12px",
            border: "1px solid #ddd",
            borderRadius: "6px",
            fontSize: "14px",
          }}
        >
          <option value="">All Status</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {/* Create/Edit Form */}
      {showForm && (
        <div
          style={{
            background: "#f9f9f9",
            padding: "20px",
            borderRadius: "12px",
            marginBottom: "20px",
            border: "1px solid #e0e0e0",
          }}
        >
          <h3 style={{ marginTop: 0 }}>
            {editingCourse ? "Edit Course" : "Create New Course"}
          </h3>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
            <div>
              <label style={{ display: "block", marginBottom: "4px", fontWeight: "600" }}>
                Course Title *
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #ddd",
                  borderRadius: "6px",
                  fontSize: "14px",
                  boxSizing: "border-box",
                }}
                placeholder="e.g., Forex Trading Fundamentals"
              />
            </div>

            <div>
              <label style={{ display: "block", marginBottom: "4px", fontWeight: "600" }}>
                Category
              </label>
              <input
                type="text"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #ddd",
                  borderRadius: "6px",
                  fontSize: "14px",
                  boxSizing: "border-box",
                }}
                placeholder="e.g., Forex, Stocks, Crypto"
              />
            </div>

            <div>
              <label style={{ display: "block", marginBottom: "4px", fontWeight: "600" }}>
                Level
              </label>
              <select
                value={formData.level}
                onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #ddd",
                  borderRadius: "6px",
                  fontSize: "14px",
                }}
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
                <option value="professional">Professional</option>
              </select>
            </div>

            <div>
              <label style={{ display: "block", marginBottom: "4px", fontWeight: "600" }}>
                Estimated Minutes
              </label>
              <input
                type="number"
                value={formData.estimated_minutes}
                onChange={(e) =>
                  setFormData({ ...formData, estimated_minutes: parseInt(e.target.value) })
                }
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #ddd",
                  borderRadius: "6px",
                  fontSize: "14px",
                  boxSizing: "border-box",
                }}
                placeholder="0"
              />
            </div>

            <div>
              <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <input
                  type="checkbox"
                  checked={formData.is_free}
                  onChange={(e) => setFormData({ ...formData, is_free: e.target.checked })}
                />
                <span style={{ fontWeight: "600" }}>Free Course</span>
              </label>
            </div>

            <div>
              <label style={{ display: "block", marginBottom: "4px", fontWeight: "600" }}>
                Price {!formData.is_free && "*"}
              </label>
              <input
                type="number"
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: parseFloat(e.target.value) })}
                disabled={formData.is_free}
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #ddd",
                  borderRadius: "6px",
                  fontSize: "14px",
                  boxSizing: "border-box",
                  opacity: formData.is_free ? 0.5 : 1,
                }}
                placeholder="0.00"
              />
            </div>
            <div>
              <label style={{ display: "block", marginBottom: "4px", fontWeight: "600" }}>
                Price currency
              </label>
              <select
                value={formData.currency}
                onChange={(e) => setFormData({ ...formData, currency: e.target.value as "KES" | "USD" })}
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #ddd",
                  borderRadius: "6px",
                  fontSize: "14px",
                  boxSizing: "border-box",
                }}
              >
                <option value="KES">KES · Kenyan Shilling</option>
                <option value="USD">USD · US Dollar</option>
              </select>
            </div>
          </div>

          <div style={{ marginTop: "16px" }}>
            <label style={{ display: "block", marginBottom: "4px", fontWeight: "600" }}>
              Description *
            </label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              style={{
                width: "100%",
                padding: "10px",
                border: "1px solid #ddd",
                borderRadius: "6px",
                fontSize: "14px",
                minHeight: "80px",
                boxSizing: "border-box",
              }}
              placeholder="Describe what students will learn..."
            />
          </div>

          <div style={{ marginTop: "16px" }}>
            <label style={{ display: "block", marginBottom: "4px", fontWeight: "600" }}>
              Learning Outcomes
            </label>
            <textarea
              value={formData.learning_outcomes}
              onChange={(e) => setFormData({ ...formData, learning_outcomes: e.target.value })}
              style={{
                width: "100%",
                padding: "10px",
                border: "1px solid #ddd",
                borderRadius: "6px",
                fontSize: "14px",
                minHeight: "60px",
                boxSizing: "border-box",
              }}
              placeholder="What will students be able to do after this course?"
            />
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "16px", fontWeight: "600" }}>
            <input
              type="checkbox"
              checked={formData.is_featured}
              onChange={(event) => setFormData({ ...formData, is_featured: event.target.checked })}
            />
            Feature this course in Academy
          </label>

          <div style={{ marginTop: "20px", display: "flex", gap: "10px" }}>
            <button
              onClick={handleSaveCourse}
              style={{
                padding: "10px 20px",
                background: "#6bb998",
                color: "white",
                border: "none",
                borderRadius: "6px",
                cursor: "pointer",
                fontWeight: "600",
              }}
            >
              {editingCourse ? "Update Course" : "Create Course"}
            </button>
            <button
              onClick={() => setShowForm(false)}
              style={{
                padding: "10px 20px",
                background: "#f0f0f0",
                color: "#666",
                border: "none",
                borderRadius: "6px",
                cursor: "pointer",
                fontWeight: "600",
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Courses Table */}
      <div
        style={{
          background: "white",
          borderRadius: "12px",
          overflow: "hidden",
          border: "1px solid #e0e0e0",
        }}
      >
        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "#999" }}>
            Loading courses...
          </div>
        ) : courses.length === 0 ? (
          <div style={{ padding: "40px", textAlign: "center", color: "#999" }}>
            No courses found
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
              <tr style={{ background: "#f5f5f5", borderBottom: "1px solid #e0e0e0" }}>
                <th
                  style={{
                    padding: "12px 16px",
                    textAlign: "left",
                    fontWeight: "600",
                    color: "#333",
                  }}
                >
                  Title
                </th>
                <th
                  style={{
                    padding: "12px 16px",
                    textAlign: "left",
                    fontWeight: "600",
                    color: "#333",
                  }}
                >
                  Level
                </th>
                <th
                  style={{
                    padding: "12px 16px",
                    textAlign: "center",
                    fontWeight: "600",
                    color: "#333",
                  }}
                >
                  Status
                </th>
                <th
                  style={{
                    padding: "12px 16px",
                    textAlign: "center",
                    fontWeight: "600",
                    color: "#333",
                  }}
                >
                  Lessons
                </th>
                <th
                  style={{
                    padding: "12px 16px",
                    textAlign: "center",
                    fontWeight: "600",
                    color: "#333",
                  }}
                >
                  Students
                </th>
                <th
                  style={{
                    padding: "12px 16px",
                    textAlign: "right",
                    fontWeight: "600",
                    color: "#333",
                  }}
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {courses.map((course) => (
                <tr
                  key={course.id}
                  onClick={() => handleSelectCourse(course.id)}
                  style={{ 
                    borderBottom: "1px solid #e0e0e0", 
                    background: highlightedCourseId === course.id ? "#e8f5e9" : "white",
                    cursor: "pointer",
                    transition: "background-color 0.2s"
                  }}
                >
                  <td style={{ padding: "12px 16px" }}>
                    <div style={{ fontWeight: "600", color: "#333" }}>{course.title}</div>
                    <div style={{ fontSize: "12px", color: "#999", marginTop: "2px" }}>
                      {course.category}
                    </div>
                  </td>
                  <td style={{ padding: "12px 16px" }}>
                    <span
                      style={{
                        display: "inline-block",
                        padding: "4px 8px",
                        background: getLevelColor(course.level),
                        color: "white",
                        borderRadius: "4px",
                        fontSize: "11px",
                        fontWeight: "600",
                        textTransform: "capitalize",
                      }}
                    >
                      {course.level}
                    </span>
                  </td>
                  <td style={{ padding: "12px 16px", textAlign: "center" }}>
                    {getStatusBadge(course.status)}
                  </td>
                  <td style={{ padding: "12px 16px", textAlign: "center", color: "#666" }}>
                    {course.lessons_count}
                  </td>
                  <td style={{ padding: "12px 16px", textAlign: "center", color: "#666" }}>
                    {course.students_enrolled}
                  </td>
                  <td style={{ padding: "12px 16px" }}>
                    <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                      <button
                        onClick={() => {
                          setSelectedCourse(course);
                          setShowDetails(true);
                        }}
                        title="View details"
                        style={{
                          padding: "6px 10px",
                          background: "#e3f2fd",
                          color: "#1976d2",
                          border: "none",
                          borderRadius: "4px",
                          cursor: "pointer",
                          fontSize: "12px",
                          fontWeight: "600",
                        }}
                      >
                        View
                      </button>
                      {course.status === "draft" && Number(course.lessons_count) > 0 && (
                        <button
                          onClick={() => handlePublish(course.id)}
                          title="Publish course"
                          style={{
                            padding: "6px 10px",
                            background: "#e8f5e9",
                            color: "#388e3c",
                            border: "none",
                            borderRadius: "4px",
                            cursor: "pointer",
                            fontSize: "12px",
                            fontWeight: "600",
                          }}
                        >
                          Publish
                        </button>
                      )}
                      {course.status === "draft" && Number(course.lessons_count) === 0 && (
                        <button
                          onClick={(event) => {
                            event.stopPropagation();
                            onManageLessons?.(course.id);
                          }}
                          title="Add a lesson before publishing this course"
                          style={{
                            padding: "6px 10px",
                            background: "#fff8e1",
                            color: "#725b16",
                            border: "none",
                            borderRadius: "4px",
                            cursor: "pointer",
                            fontSize: "12px",
                            fontWeight: "600",
                          }}
                        >
                          Add lesson
                        </button>
                      )}
                      {course.status === "published" && (
                        <button
                          onClick={() => handleArchive(course.id)}
                          title="Archive course"
                          style={{
                            padding: "6px 10px",
                            background: "#f5f5f5",
                            color: "#999",
                            border: "none",
                            borderRadius: "4px",
                            cursor: "pointer",
                            fontSize: "12px",
                            fontWeight: "600",
                          }}
                        >
                          Archive
                        </button>
                      )}
                      <button
                        onClick={() => handleEdit(course)}
                        title="Edit course"
                        style={{
                          padding: "6px 10px",
                          background: "#fff3e0",
                          color: "#f57c00",
                          border: "none",
                          borderRadius: "4px",
                          cursor: "pointer",
                          fontSize: "12px",
                          fontWeight: "600",
                        }}
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(course.id, course.title)}
                        title="Delete course"
                        style={{
                          padding: "6px 10px",
                          background: "#ffebee",
                          color: "#d32f2f",
                          border: "none",
                          borderRadius: "4px",
                          cursor: "pointer",
                          fontSize: "12px",
                          fontWeight: "600",
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Course Details Modal */}
      {showDetails && selectedCourse && (
        <CourseDetailsModal
          course={selectedCourse}
          onClose={() => setShowDetails(false)}
          onRefresh={loadCourses}
        />
      )}
    </div>
  );
}

// Course Details Modal Component
function CourseDetailsModal({
  course,
  onClose,
  onRefresh,
}: {
  course: Course;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [details, setDetails] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDetails();
  }, [course.id]);

  const loadDetails = async () => {
    try {
      const response = await fetch(`${API_URL}/api/admin-courses/${course.id}`, {
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json();
        setDetails(data);
      }
    } catch (error) {
      console.error("Failed to load details:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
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
      onClick={onClose}
    >
      <div
        style={{
          background: "white",
          borderRadius: "12px",
          maxWidth: "600px",
          maxHeight: "80vh",
          overflow: "auto",
          padding: "24px",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <h2 style={{ margin: 0 }}>{course.title}</h2>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              fontSize: "24px",
              cursor: "pointer",
              color: "#999",
            }}
          >
            ✕
          </button>
        </div>

        {loading ? (
          <div style={{ textAlign: "center", color: "#999" }}>Loading...</div>
        ) : details ? (
          <>
            <div style={{ marginBottom: "20px" }}>
              <h4>📖 Lessons ({details.lessons.length})</h4>
              {details.lessons.length === 0 ? (
                <p style={{ color: "#999" }}>No lessons yet</p>
              ) : (
                <ul style={{ margin: 0, paddingLeft: "20px" }}>
                  {details.lessons.map((lesson: any) => (
                    <li key={lesson.id}>
                      {lesson.title} ({lesson.estimated_minutes} min)
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div style={{ marginBottom: "20px" }}>
              <h4>🎯 Quizzes ({details.quizzes.length})</h4>
              {details.quizzes.length === 0 ? (
                <p style={{ color: "#999" }}>No quizzes yet</p>
              ) : (
                <ul style={{ margin: 0, paddingLeft: "20px" }}>
                  {details.quizzes.map((quiz: any) => (
                    <li key={quiz.id}>
                      {quiz.title} ({quiz.questions_count} questions)
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div style={{ marginBottom: "20px" }}>
              <h4>✅ Assignments ({details.assignments.length})</h4>
              {details.assignments.length === 0 ? (
                <p style={{ color: "#999" }}>No assignments yet</p>
              ) : (
                <ul style={{ margin: 0, paddingLeft: "20px" }}>
                  {details.assignments.map((assignment: any) => (
                    <li key={assignment.id}>{assignment.title}</li>
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : null}

        <button
          onClick={onClose}
          style={{
            width: "100%",
            padding: "10px",
            background: "#6bb998",
            color: "white",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
            fontWeight: "600",
            marginTop: "20px",
          }}
        >
          Close
        </button>
      </div>
    </div>
  );
}
