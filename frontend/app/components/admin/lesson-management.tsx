import { useEffect, useState } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

interface Lesson {
  id: number;
  course_id: number;
  module_id: number | null;
  title: string;
  content: string;
  position: number;
  estimated_minutes: number;
  created_at: string;
  materials_count?: number;
}

interface Material {
  id: number;
  lesson_id: number;
  title: string;
  type: "video" | "pdf" | "image" | "document" | "link";
  url: string;
  size_mb?: number | null;
}

interface CourseModule {
  id: number;
  course_id: number;
  title: string;
  description: string | null;
  position: number;
}

interface LessonFormData {
  title: string;
  content: string;
  estimated_minutes: number;
  module_id: number | null;
}

const INITIAL_FORM: LessonFormData = {
  title: "",
  content: "",
  estimated_minutes: 0,
  module_id: null,
};

export function LessonManagement({ courseId }: { courseId?: number }) {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [formData, setFormData] = useState<LessonFormData>(INITIAL_FORM);
  const [message, setMessage] = useState("");
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [showMaterials, setShowMaterials] = useState(false);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [materialTitle, setMaterialTitle] = useState("");
  const [materialType, setMaterialType] = useState<"video" | "pdf" | "image" | "document" | "link">("pdf");
  const [materialUrl, setMaterialUrl] = useState("");
  const [showMaterialForm, setShowMaterialForm] = useState(false);
  const [showModuleForm, setShowModuleForm] = useState(false);
  const [moduleTitle, setModuleTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Load lessons on mount
  useEffect(() => {
    loadLessons();
  }, [courseId]);

  const loadLessons = async () => {
    if (!courseId) {
      setLessons([]);
      setModules([]);
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/admin-courses/${courseId}`, {
        credentials: "include",
      });
      const data = await response.json() as {
        lessons?: Lesson[];
        modules?: CourseModule[];
        error?: string;
      };

      if (!response.ok) throw new Error(data.error ?? "Failed to load lessons.");
      setLessons(data.lessons ?? []);
      setModules(data.modules ?? []);
    } catch (error) {
      console.error("Failed to load lessons:", error);
      showMessage(`❌ ${error instanceof Error ? error.message : "Failed to load lessons."}`);
    } finally {
      setLoading(false);
    }
  };

  const showMessage = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(""), 3000);
  };

  const handleCreateNew = () => {
    setEditingLesson(null);
    setFormData({ ...INITIAL_FORM, module_id: modules[0]?.id ?? null });
    setShowForm(true);
  };

  const handleEdit = (lesson: Lesson) => {
    setEditingLesson(lesson);
    setFormData({
      title: lesson.title,
      content: lesson.content,
      estimated_minutes: lesson.estimated_minutes,
      module_id: lesson.module_id,
    });
    setShowForm(true);
  };

  const handleSaveLesson = async () => {
    const title = formData.title.trim();
    const content = formData.content.trim();
    if (title.length < 3 || title.length > 160) {
      showMessage("❌ Lesson title must be between 3 and 160 characters.");
      return;
    }
    if (content.length < 10 || content.length > 50000) {
      showMessage("❌ Lesson content must be between 10 and 50,000 characters.");
      return;
    }
    if (!Number.isInteger(formData.estimated_minutes) || formData.estimated_minutes < 0 || formData.estimated_minutes > 65535) {
      showMessage("❌ Duration must be a whole number between 0 and 65,535 minutes.");
      return;
    }
    if (!courseId) {
      showMessage("❌ Select a course before creating a lesson.");
      return;
    }

    setSubmitting(true);
    try {
      const method = editingLesson ? "PATCH" : "POST";
      const url = editingLesson
        ? `${API_URL}/api/admin-courses/${courseId}/lessons/${editingLesson.id}`
        : `${API_URL}/api/admin-courses/${courseId}/lessons`;

      const response = await fetch(url, {
        method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, title, content }),
      });
      const result = await response.json() as { error?: string; details?: string[] };

      if (response.ok) {
        showMessage(editingLesson ? "✅ Lesson updated" : "✅ Lesson created");
        setShowForm(false);
        await loadLessons();
      } else {
        const details = result.details?.length ? ` ${result.details.join(" ")}` : "";
        showMessage(`❌ ${result.error ?? "Failed to save lesson."}${details}`);
      }
    } catch (error) {
      console.error("Error saving lesson:", error);
      showMessage(`❌ ${error instanceof Error ? error.message : "Error saving lesson."}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteLesson = async (lessonId: number) => {
    if (!confirm("Are you sure you want to delete this lesson?")) return;

    setSubmitting(true);
    try {
      const response = await fetch(
        `${API_URL}/api/admin-courses/${courseId}/lessons/${lessonId}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      if (response.ok) {
        showMessage("✅ Lesson deleted");
        loadLessons();
      } else {
        showMessage("❌ Failed to delete lesson");
      }
    } catch (error) {
      console.error("Error deleting lesson:", error);
      showMessage("❌ Error deleting lesson");
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewMaterials = async (lesson: Lesson) => {
    setSelectedLesson(lesson);
    setShowMaterials(true);
    // Load materials for this lesson
    try {
      const response = await fetch(`${API_URL}/api/admin-courses/${courseId}`, { credentials: "include" });
      if (response.ok) {
        const data = await response.json() as { materials?: Material[] };
        setMaterials((data.materials ?? []).filter((material) => material.lesson_id === lesson.id));
      } else {
        const result = await response.json() as { error?: string };
        throw new Error(result.error ?? "Could not load learning resources.");
      }
    } catch (error) {
      console.error("Failed to load materials:", error);
    }
  };

  const handleAddMaterial = async () => {
    if (!selectedLesson) return;

    if (!materialTitle.trim()) {
      showMessage("❌ Please enter material title");
      return;
    }

    try {
      new URL(materialUrl);
    } catch {
      showMessage("❌ Enter a valid URL for this learning resource.");
      return;
    }

    setSubmitting(true);
    try {
      const materialData = {
        title: materialTitle,
        type: materialType,
        url: materialUrl,
        position: materials.length,
      };

      const response = await fetch(
        `${API_URL}/api/admin-courses/${courseId}/lessons/${selectedLesson.id}/materials`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(materialData),
        }
      );

      if (response.ok) {
        showMessage("✅ Material added");
        setMaterialTitle("");
        setMaterialUrl("");
        setMaterialType("pdf");
        setShowMaterialForm(false);
        // Reload materials
        handleViewMaterials(selectedLesson);
      } else {
        const error = await response.json();
        showMessage(`❌ ${error.message || "Failed to add material"}`);
      }
    } catch (error) {
      console.error("Error adding material:", error);
      showMessage("❌ Error adding material");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteMaterial = async (materialId: number) => {
    if (!selectedLesson) return;

    if (!confirm("Delete this material?")) return;

    setSubmitting(true);
    try {
      const response = await fetch(
        `${API_URL}/api/admin-courses/${courseId}/lessons/${selectedLesson.id}/materials/${materialId}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      if (response.ok) {
        showMessage("✅ Material deleted");
        handleViewMaterials(selectedLesson);
      } else {
        showMessage("❌ Failed to delete material");
      }
    } catch (error) {
      console.error("Error deleting material:", error);
      showMessage("❌ Error deleting material");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateModule = async () => {
    if (!courseId || moduleTitle.trim().length < 2) {
      showMessage("❌ Enter a module title with at least two characters.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/api/admin-courses/${courseId}/modules`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: moduleTitle.trim() }),
      });
      const result = await response.json() as { id?: number; error?: string };
      if (!response.ok || !result.id) throw new Error(result.error ?? "Could not create module.");
      setModuleTitle("");
      setShowModuleForm(false);
      await loadLessons();
      setFormData((current) => ({ ...current, module_id: result.id ?? null }));
      showMessage("✅ Module created");
    } catch (error) {
      showMessage(`❌ ${error instanceof Error ? error.message : "Could not create module."}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRenameModule = async (module: CourseModule) => {
    const title = window.prompt("Module title", module.title)?.trim();
    if (!title || title === module.title) return;
    try {
      const response = await fetch(`${API_URL}/api/admin-courses/${courseId}/modules/${module.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not update module.");
      await loadLessons();
      showMessage("✅ Module updated");
    } catch (error) {
      showMessage(`❌ ${error instanceof Error ? error.message : "Could not update module."}`);
    }
  };

  const handleDeleteModule = async (module: CourseModule) => {
    if (!window.confirm(`Delete the empty module "${module.title}"?`)) return;
    try {
      const response = await fetch(`${API_URL}/api/admin-courses/${courseId}/modules/${module.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not delete module.");
      await loadLessons();
      showMessage("✅ Module deleted");
    } catch (error) {
      showMessage(`❌ ${error instanceof Error ? error.message : "Could not delete module."}`);
    }
  };

  const getMaterialIcon = (type: string) => {
    const icons: Record<string, string> = {
      video: "🎥",
      pdf: "📄",
      document: "📝",
      link: "🔗",
    };
    return icons[type] || "📎";
  };

  return (
    <div style={{ padding: "20px", maxWidth: "1000px" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "24px",
        }}
      >
        <div>
          <h2 style={{ margin: 0, marginBottom: "4px" }}>📚 Lesson Management</h2>
          <p style={{ margin: 0, fontSize: "13px", color: "#666" }}>
            Course ID: {courseId}
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setShowModuleForm((visible) => !visible)}
            disabled={submitting}
            style={{
              padding: "12px 18px",
              background: "#fff",
              color: "#315d40",
              border: "1px solid #cbd9ce",
              borderRadius: "8px",
              fontSize: "14px",
              fontWeight: "600",
              cursor: "pointer",
            }}
          >
            + Add Module
          </button>
          <button
            type="button"
            onClick={handleCreateNew}
            disabled={submitting || modules.length === 0}
            style={{
              padding: "12px 24px",
              background: "#6bb998",
              color: "white",
              border: "none",
              borderRadius: "8px",
              fontSize: "15px",
              fontWeight: "600",
              cursor: "pointer",
              opacity: submitting || modules.length === 0 ? 0.6 : 1,
            }}
          >
            + Add Lesson
          </button>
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
            borderLeft: `4px solid ${message.includes("❌") ? "#d32f2f" : "#2e7d32"}`,
          }}
        >
          {message}
        </div>
      )}

      {showModuleForm && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void handleCreateModule();
          }}
          style={{
            display: "flex",
            gap: "10px",
            marginBottom: "16px",
            padding: "14px",
            background: "#fff",
            border: "1px solid #e0e0e0",
            borderRadius: "8px",
          }}
        >
          <input
            aria-label="New module title"
            value={moduleTitle}
            onChange={(event) => setModuleTitle(event.target.value)}
            maxLength={160}
            placeholder="Module title"
            style={{ flex: 1, minWidth: 0, padding: "10px", border: "1px solid #ddd", borderRadius: "6px" }}
          />
          <button type="submit" disabled={submitting}>Create module</button>
        </form>
      )}

      {!loading && (
        <section aria-label="Course modules" style={{ marginBottom: "20px" }}>
          {modules.map((module) => {
            const moduleLessonCount = lessons.filter((lesson) => lesson.module_id === module.id).length;
            return (
              <article
                key={module.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "12px",
                  padding: "12px 14px",
                  marginBottom: "8px",
                  background: "#f7f9f8",
                  border: "1px solid #e0e0e0",
                  borderRadius: "8px",
                }}
              >
                <div>
                  <strong>{module.position + 1}. {module.title}</strong>
                  <span style={{ display: "block", fontSize: "12px", color: "#777" }}>
                    {moduleLessonCount} lesson{moduleLessonCount === 1 ? "" : "s"}
                  </span>
                </div>
                <div style={{ display: "flex", gap: "6px" }}>
                  <button type="button" onClick={() => void handleRenameModule(module)}>Rename</button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteModule(module)}
                    disabled={moduleLessonCount > 0}
                    title={moduleLessonCount > 0 ? "Move or delete its lessons first" : "Delete empty module"}
                  >
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
          {modules.length === 0 && (
            <p style={{ color: "#777" }}>Create a module before adding lessons.</p>
          )}
        </section>
      )}

      {/* Loading */}
      {loading && (
        <div style={{ textAlign: "center", padding: "40px", color: "#999" }}>
          Loading lessons...
        </div>
      )}

      {/* Create/Edit Form */}
      {showForm && (
        <div
          style={{
            background: "white",
            padding: "24px",
            borderRadius: "12px",
            marginBottom: "24px",
            border: "1px solid #e0e0e0",
            boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
          }}
        >
          <h3 style={{ marginTop: 0, marginBottom: "20px", fontSize: "16px" }}>
            {editingLesson ? "✏️ Edit Lesson" : "📝 Create New Lesson"}
          </h3>

          {/* Lesson Title */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "13px", color: "#333" }}>
              Lesson Title *
            </label>
            <input
              type="text"
              value={formData.title}
              maxLength={160}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              style={{
                width: "100%",
                padding: "10px 12px",
                border: "1px solid #ddd",
                borderRadius: "6px",
                fontSize: "14px",
                boxSizing: "border-box",
                fontFamily: "inherit",
              }}
              placeholder="e.g., Introduction to Forex Trading"
            />
            <div style={{ fontSize: "12px", color: "#999", marginTop: "4px" }}>
              Min 3 characters
            </div>
          </div>

          {/* Lesson Content */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "13px", color: "#333" }}>
              Course Module *
            </label>
            <select
              value={formData.module_id ?? ""}
              onChange={(event) => setFormData({
                ...formData,
                module_id: event.target.value ? Number(event.target.value) : null,
              })}
              required
              style={{ width: "100%", padding: "10px 12px", border: "1px solid #ddd", borderRadius: "6px" }}
            >
              <option value="" disabled>Select a module</option>
              {modules.map((module) => (
                <option key={module.id} value={module.id}>{module.title}</option>
              ))}
            </select>
          </div>

          {/* Lesson Content */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "13px", color: "#333" }}>
              Lesson Content *
            </label>
            <textarea
              value={formData.content}
              maxLength={50000}
              onChange={(e) => setFormData({ ...formData, content: e.target.value })}
              style={{
                width: "100%",
                padding: "10px 12px",
                border: "1px solid #ddd",
                borderRadius: "6px",
                fontSize: "14px",
                boxSizing: "border-box",
                minHeight: "200px",
                fontFamily: "inherit",
                lineHeight: "1.5",
              }}
              placeholder="Write your lesson content here. Explain the topic in detail..."
            />
            <div style={{ fontSize: "12px", color: "#999", marginTop: "4px" }}>
              Min 10 characters. Max 50,000 characters.
            </div>
          </div>

          {/* Duration */}
          <div style={{ marginBottom: "20px" }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "13px", color: "#333" }}>
              Estimated Duration (minutes) - Optional
            </label>
            <input
              type="number"
              min="0"
              value={formData.estimated_minutes}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  estimated_minutes: parseInt(e.target.value) || 0,
                })
              }
              style={{
                width: "150px",
                padding: "10px 12px",
                border: "1px solid #ddd",
                borderRadius: "6px",
                fontSize: "14px",
                boxSizing: "border-box",
              }}
              placeholder="30"
            />
          </div>

          {/* Form Buttons */}
          <div style={{ display: "flex", gap: "12px" }}>
            <button
              onClick={handleSaveLesson}
              disabled={submitting}
              style={{
                padding: "10px 24px",
                background: "#2e7d32",
                color: "white",
                border: "none",
                borderRadius: "6px",
                fontSize: "14px",
                fontWeight: "600",
                cursor: submitting ? "not-allowed" : "pointer",
                opacity: submitting ? 0.6 : 1,
                transition: "all 0.3s",
              }}
              onMouseEnter={(e) => !submitting && (e.currentTarget.style.background = "#1b5e20")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "#2e7d32")}
            >
              {submitting ? "Saving..." : editingLesson ? "Update Lesson" : "Create Lesson"}
            </button>
            <button
              onClick={() => setShowForm(false)}
              disabled={submitting}
              style={{
                padding: "10px 24px",
                background: "#f0f0f0",
                color: "#333",
                border: "1px solid #ddd",
                borderRadius: "6px",
                fontSize: "14px",
                fontWeight: "600",
                cursor: "pointer",
                transition: "all 0.3s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#e8e8e8")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "#f0f0f0")}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Lessons List */}
      {!loading && (
        <div>
          {lessons.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "60px 20px",
                color: "#999",
                background: "#f9f9f9",
                borderRadius: "8px",
              }}
            >
              <div style={{ fontSize: "40px", marginBottom: "12px" }}>📚</div>
              <div style={{ fontSize: "15px", fontWeight: "600", marginBottom: "6px" }}>
                No Lessons Yet
              </div>
              <div style={{ fontSize: "13px", color: "#bbb" }}>
                Click "Add Lesson" to create your first lesson
              </div>
            </div>
          ) : (
            <div style={{ display: "grid", gap: "12px" }}>
              {lessons.map((lesson, index) => (
                <div
                  key={lesson.id}
                  style={{
                    background: "white",
                    border: "1px solid #e0e0e0",
                    borderRadius: "8px",
                    padding: "16px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                    transition: "all 0.2s",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.boxShadow = "0 2px 8px rgba(0,0,0,0.1)")}
                  onMouseLeave={(e) => (e.currentTarget.style.boxShadow = "0 1px 3px rgba(0,0,0,0.05)")}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
                      <span
                        style={{
                          display: "inline-block",
                          background: "#e3f2fd",
                          color: "#1976d2",
                          padding: "4px 10px",
                          borderRadius: "4px",
                          fontSize: "12px",
                          fontWeight: "600",
                          minWidth: "30px",
                          textAlign: "center",
                        }}
                      >
                        {index + 1}
                      </span>
                      <div>
                        <div style={{ fontWeight: "600", fontSize: "14px", color: "#333" }}>
                          {lesson.title}
                        </div>
                        <div style={{ fontSize: "11px", color: "#54705d", marginTop: "2px" }}>
                          {modules.find((module) => module.id === lesson.module_id)?.title ?? "No module"}
                        </div>
                        <div style={{ fontSize: "12px", color: "#999", marginTop: "2px" }}>
                          {lesson.estimated_minutes} min
                        </div>
                      </div>
                    </div>
                    <div
                      style={{
                        fontSize: "13px",
                        color: "#666",
                        lineHeight: "1.5",
                        maxHeight: "60px",
                        overflow: "hidden",
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                      }}
                    >
                      {lesson.content?.substring(0, 100)}
                      {lesson.content?.length > 100 ? "..." : ""}
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      gap: "6px",
                      marginLeft: "12px",
                      flexShrink: 0,
                    }}
                  >
                    <button
                      onClick={() => handleEdit(lesson)}
                      title="Edit lesson"
                      style={{
                        padding: "6px 12px",
                        background: "#fff3e0",
                        color: "#f57c00",
                        border: "none",
                        borderRadius: "4px",
                        fontSize: "12px",
                        fontWeight: "600",
                        cursor: "pointer",
                        transition: "all 0.2s",
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "#ffe0b2")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "#fff3e0")}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteLesson(lesson.id)}
                      disabled={submitting}
                      title="Delete lesson"
                      style={{
                        padding: "6px 12px",
                        background: "#ffebee",
                        color: "#d32f2f",
                        border: "none",
                        borderRadius: "4px",
                        fontSize: "12px",
                        fontWeight: "600",
                        cursor: "pointer",
                        transition: "all 0.2s",
                        opacity: submitting ? 0.6 : 1,
                      }}
                      onMouseEnter={(e) => !submitting && (e.currentTarget.style.background = "#ef5350")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "#ffebee")}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Materials Modal */}
      {showMaterials && selectedLesson && (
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
          onClick={() => setShowMaterials(false)}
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
            <h3 style={{ marginTop: 0 }}>
              📎 Materials for "{selectedLesson.title}"
            </h3>

            {/* Add Material Form */}
            {!showMaterialForm ? (
              <button
                onClick={() => setShowMaterialForm(true)}
                style={{
                  width: "100%",
                  padding: "12px",
                  background: "#e8f5e9",
                  color: "#2e7d32",
                  border: "2px dashed #2e7d32",
                  borderRadius: "8px",
                  fontSize: "14px",
                  fontWeight: "600",
                  cursor: "pointer",
                  marginBottom: "16px",
                }}
              >
                + Add Material
              </button>
            ) : (
              <div
                style={{
                  background: "#f9f9f9",
                  padding: "16px",
                  borderRadius: "8px",
                  marginBottom: "16px",
                }}
              >
                <h4 style={{ marginTop: 0 }}>Add New Material</h4>

                {/* Material Title */}
                <div style={{ marginBottom: "12px" }}>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "12px" }}>
                    Material Title *
                  </label>
                  <input
                    type="text"
                    value={materialTitle}
                    onChange={(e) => setMaterialTitle(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px",
                      border: "1px solid #ddd",
                      borderRadius: "4px",
                      fontSize: "12px",
                      boxSizing: "border-box",
                    }}
                    placeholder="Material title..."
                  />
                </div>

                {/* Material Type */}
                <div style={{ marginBottom: "12px" }}>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "12px" }}>
                    Material Type *
                  </label>
                  <select
                    value={materialType}
                    onChange={(e) =>
                      setMaterialType(e.target.value as "video" | "pdf" | "image" | "document" | "link")
                    }
                    style={{
                      width: "100%",
                      padding: "8px",
                      border: "1px solid #ddd",
                      borderRadius: "4px",
                      fontSize: "12px",
                      boxSizing: "border-box",
                    }}
                  >
                    <option value="pdf">📄 PDF</option>
                    <option value="video">🎥 Video</option>
                    <option value="image">🖼️ Image</option>
                    <option value="document">📝 Document</option>
                    <option value="link">🔗 External Link</option>
                  </select>
                </div>

                {/* Material URL/Link */}
                <div style={{ marginBottom: "12px" }}>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "12px" }}>
                    Resource URL *
                  </label>
                  <input
                    type="url"
                    value={materialUrl}
                    onChange={(e) => setMaterialUrl(e.target.value)}
                    required
                    style={{
                      width: "100%",
                      padding: "8px",
                      border: "1px solid #ddd",
                      borderRadius: "4px",
                      fontSize: "12px",
                      boxSizing: "border-box",
                    }}
                    placeholder="https://..."
                  />
                  <small style={{ display: "block", marginTop: "5px", color: "#777" }}>
                    Add a trusted hosted resource URL. Files are not uploaded to the server by this form.
                  </small>
                </div>

                {/* Form Buttons */}
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    onClick={handleAddMaterial}
                    disabled={submitting}
                    style={{
                      flex: 1,
                      padding: "8px",
                      background: "#2e7d32",
                      color: "white",
                      border: "none",
                      borderRadius: "4px",
                      fontSize: "12px",
                      fontWeight: "600",
                      cursor: "pointer",
                    }}
                  >
                    {submitting ? "Adding..." : "Add Material"}
                  </button>
                  <button
                    onClick={() => setShowMaterialForm(false)}
                    style={{
                      flex: 1,
                      padding: "8px",
                      background: "#ddd",
                      color: "#333",
                      border: "none",
                      borderRadius: "4px",
                      fontSize: "12px",
                      fontWeight: "600",
                      cursor: "pointer",
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Materials List */}
            {materials.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "24px",
                  color: "#999",
                  background: "#f5f5f5",
                  borderRadius: "8px",
                }}
              >
                No materials yet
              </div>
            ) : (
              <div>
                {materials.map((material) => (
                  <div
                    key={material.id}
                    style={{
                      padding: "12px",
                      border: "1px solid #e0e0e0",
                      borderRadius: "8px",
                      marginBottom: "8px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: "600", fontSize: "13px" }}>
                        {getMaterialIcon(material.type)} {material.title}
                      </div>
                      <div style={{ fontSize: "12px", color: "#999", marginTop: "4px" }}>
                        {material.type}
                        {material.size_mb ? ` • ${material.size_mb} MB` : ""}
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteMaterial(material.id)}
                      disabled={submitting}
                      style={{
                        padding: "6px 10px",
                        background: "#ffebee",
                        color: "#d32f2f",
                        border: "none",
                        borderRadius: "4px",
                        fontSize: "12px",
                        fontWeight: "600",
                        cursor: "pointer",
                      }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Close Button */}
            <button
              onClick={() => setShowMaterials(false)}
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
                marginTop: "16px",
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
