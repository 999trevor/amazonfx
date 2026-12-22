import { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

interface ClassResource {
  id: number;
  title: string;
  description?: string;
  file_type: "pdf" | "document" | "image" | "video" | "spreadsheet" | "other";
  file_url: string | null;
  file_name: string | null;
  file_size_mb?: number;
  download_count: number;
  is_public: boolean;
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
  is_public: boolean;
  allow_comments: boolean;
  allow_q_and_a: boolean;
  created_at: string;
}

interface Props {
  classId: number;
  className: string;
}

type ResourceFileType = ClassResource["file_type"];

function getUploadedResourceType(file: File): ResourceFileType | null {
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (extension === "pdf") return "pdf";
  if (["doc", "docx", "odt", "txt", "ppt", "pptx"].includes(extension ?? "")) return "document";
  if (["csv", "xls", "xlsx"].includes(extension ?? "")) return "spreadsheet";
  if (["png", "jpg", "jpeg", "webp"].includes(extension ?? "")) return "image";
  if (["mp4", "webm"].includes(extension ?? "")) return "video";
  return null;
}

export function ClassResourcesLivestream({ classId, className }: Props) {
  const [tab, setTab] = useState<"resources" | "livestreams">("resources");
  const [resources, setResources] = useState<ClassResource[]>([]);
  const [livestreams, setLivestreams] = useState<Livestream[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  // Resource form state
  const [showResourceForm, setShowResourceForm] = useState(false);
  const [resourceSource, setResourceSource] = useState<"upload" | "link">("upload");
  const [resourceFile, setResourceFile] = useState<File | null>(null);
  const [editingResourceId, setEditingResourceId] = useState<number | null>(null);
  const [resourceEditForm, setResourceEditForm] = useState({ title: "", description: "", is_public: true });
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [resourceForm, setResourceForm] = useState({
    title: "",
    description: "",
    file_type: "pdf" as ResourceFileType,
    file_url: "",
    file_size_mb: "",
    is_public: true,
  });

  // Livestream form state
  const [showLivestreamForm, setShowLivestreamForm] = useState(false);
  const [livestreamForm, setLivestreamForm] = useState({
    title: "",
    description: "",
    scheduled_start_at: "",
    scheduled_end_at: "",
    stream_provider: "youtube" as const,
    stream_url: "",
    stream_key: "",
    is_public: true,
    allow_comments: true,
    allow_q_and_a: true,
    max_viewers: "",
  });

  // Load resources and livestreams on mount
  useEffect(() => {
    if (classId) {
      loadResources();
      loadLivestreams();
    }
  }, [classId]);

  const showMsg = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(""), 4000);
  };

  const loadResources = async () => {
    try {
      const response = await fetch(`${API_URL}/api/classes/${classId}/resources/admin`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });

      if (response.ok) {
        const data = await response.json();
        setResources(data.resources || []);
      }
    } catch (error) {
      console.error("Failed to load resources:", error);
      showMsg("❌ Failed to load resources");
    }
  };

  const loadLivestreams = async () => {
    try {
      const response = await fetch(`${API_URL}/api/classes/${classId}/livestreams/admin`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });

      if (response.ok) {
        const data = await response.json();
        setLivestreams(data.livestreams || []);
      }
    } catch (error) {
      console.error("Failed to load livestreams:", error);
      showMsg("❌ Failed to load livestreams");
    }
  };

  // ==================== RESOURCES ====================

  const handleAddResource = async () => {
    if (resourceForm.title.trim().length < 3) {
      showMsg("❌ Enter a title of at least 3 characters.");
      return;
    }
    if (resourceSource === "upload" && (!resourceFile || !getUploadedResourceType(resourceFile))) {
      showMsg("❌ Choose a supported PDF, Office, text/CSV, image, MP4, or WebM file.");
      return;
    }
    if (resourceSource === "link" && !resourceForm.file_url.trim()) {
      showMsg("❌ Enter an HTTP or HTTPS resource URL.");
      return;
    }

    setLoading(true);
    try {
      let response: Response;
      if (resourceSource === "upload" && resourceFile) {
        const query = new URLSearchParams({
          title: resourceForm.title.trim(),
          description: resourceForm.description.trim(),
          file_type: getUploadedResourceType(resourceFile) ?? "",
          filename: resourceFile.name,
          is_public: String(resourceForm.is_public),
        });
        response = await fetch(`${API_URL}/api/classes/${classId}/resources/upload?${query}`, {
          method: "PUT",
          headers: { "Content-Type": resourceFile.type || "application/octet-stream", ...getAuthHeaders() },
          credentials: "include",
          body: resourceFile,
        });
      } else {
        response = await fetch(`${API_URL}/api/classes/${classId}/resources`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          credentials: "include",
          body: JSON.stringify({
            ...resourceForm,
            title: resourceForm.title.trim(),
            file_url: resourceForm.file_url.trim(),
            file_size_mb: resourceForm.file_size_mb ? parseFloat(resourceForm.file_size_mb) : undefined,
          }),
        });
      }

      if (response.ok) {
        showMsg("✅ Resource added successfully");
        setResourceFile(null);
        setResourceForm({
          title: "",
          description: "",
          file_type: "pdf",
          file_url: "",
          file_size_mb: "",
          is_public: true,
        });
        setShowResourceForm(false);
        await loadResources();
      } else {
        const error = await response.json().catch(() => ({}));
        showMsg(`❌ ${error.error || "Failed to add resource"}`);
      }
    } catch (error) {
      console.error("Error:", error);
      showMsg("❌ Error adding resource");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteResource = async (resourceId: number) => {
    if (!confirm("Delete this resource? This action cannot be undone.")) return;

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/classes/${classId}/resources/${resourceId}`, {
        method: "DELETE",
        credentials: "include",
        headers: getAuthHeaders(),
      });

      if (response.ok) {
        showMsg("✅ Resource deleted");
        loadResources();
      } else {
        showMsg("❌ Failed to delete resource");
      }
    } catch (error) {
      console.error("Error:", error);
      showMsg("❌ Error deleting resource");
    } finally {
      setLoading(false);
    }
  };

  const beginResourceEdit = (resource: ClassResource) => {
    setEditingResourceId(resource.id);
    setResourceEditForm({
      title: resource.title,
      description: resource.description ?? "",
      is_public: Boolean(resource.is_public),
    });
    setReplacementFile(null);
  };

  const handleSaveResource = async (resource: ClassResource) => {
    if (resourceEditForm.title.trim().length < 3) {
      showMsg("❌ Title must be at least 3 characters.");
      return;
    }

    setLoading(true);
    try {
      const detailsResponse = await fetch(`${API_URL}/api/classes/${classId}/resources/${resource.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          title: resourceEditForm.title.trim(),
          description: resourceEditForm.description.trim(),
          is_public: resourceEditForm.is_public,
        }),
      });
      if (!detailsResponse.ok) {
        const error = await detailsResponse.json().catch(() => ({})) as { error?: string };
        throw new Error(error.error ?? "Could not update resource details.");
      }

      if (replacementFile) {
        const query = new URLSearchParams({ filename: replacementFile.name });
        const fileResponse = await fetch(
          `${API_URL}/api/classes/${classId}/resources/${resource.id}/file?${query}`,
          {
            method: "PUT",
            headers: { "Content-Type": replacementFile.type || "application/octet-stream", ...getAuthHeaders() },
            credentials: "include",
            body: replacementFile,
          },
        );
        if (!fileResponse.ok) {
          const error = await fileResponse.json().catch(() => ({})) as { error?: string };
          await loadResources();
          throw new Error(`Details were saved, but the file was not replaced. ${error.error ?? "Try again."}`);
        }
      }

      await loadResources();
      setEditingResourceId(null);
      setReplacementFile(null);
      showMsg(replacementFile ? "✅ Resource details and file updated" : "✅ Resource details updated");
    } catch (error) {
      console.error("Could not update resource:", error);
      showMsg(`❌ ${error instanceof Error ? error.message : "Could not update resource."}`);
    } finally {
      setLoading(false);
    }
  };

  const handlePreviewResource = async (resource: ClassResource) => {
    if (resource.file_url) {
      window.open(resource.file_url, "_blank", "noopener,noreferrer");
      return;
    }
    const preview = window.open("about:blank", "_blank");
    if (!preview) {
      showMsg("❌ Allow pop-ups to preview this resource.");
      return;
    }
    try {
      const response = await fetch(`${API_URL}/api/classes/${classId}/resources/${resource.id}/download`, {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(error.error ?? "Could not open this resource.");
      }
      const fileUrl = URL.createObjectURL(await response.blob());
      preview.opener = null;
      preview.location.href = fileUrl;
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 60_000);
    } catch (error) {
      preview.close();
      showMsg(`❌ ${error instanceof Error ? error.message : "Could not open this resource."}`);
    }
  };

  // ==================== LIVESTREAMS ====================

  const handleAddLivestream = async () => {
    if (
      livestreamForm.title.trim().length < 3 ||
      !livestreamForm.scheduled_start_at ||
      !livestreamForm.scheduled_end_at
    ) {
      showMsg("❌ Enter a title of at least 3 characters and both schedule times.");
      return;
    }

    const startAt = new Date(livestreamForm.scheduled_start_at);
    const endAt = new Date(livestreamForm.scheduled_end_at);
    if (!Number.isFinite(startAt.getTime()) || !Number.isFinite(endAt.getTime())) {
      showMsg("❌ Enter valid start and end times.");
      return;
    }
    if (endAt <= startAt) {
      showMsg("❌ End time must be after start time");
      return;
    }

    const streamUrl = livestreamForm.stream_url.trim();
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/classes/${classId}/livestreams`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          title: livestreamForm.title.trim(),
          description: livestreamForm.description.trim() || undefined,
          scheduled_start_at: startAt.toISOString(),
          scheduled_end_at: endAt.toISOString(),
          stream_provider: livestreamForm.stream_provider,
          stream_url: streamUrl || undefined,
          stream_key: livestreamForm.stream_key || undefined,
          is_public: livestreamForm.is_public,
          allow_comments: livestreamForm.allow_comments,
          allow_q_and_a: livestreamForm.allow_q_and_a,
          max_viewers: livestreamForm.max_viewers ? parseInt(livestreamForm.max_viewers) : undefined,
        }),
      });

      if (response.ok) {
        showMsg("✅ Livestream scheduled successfully");
        setLivestreamForm({
          title: "",
          description: "",
          scheduled_start_at: "",
          scheduled_end_at: "",
          stream_provider: "youtube",
          stream_url: "",
          stream_key: "",
          is_public: true,
          allow_comments: true,
          allow_q_and_a: true,
          max_viewers: "",
        });
        setShowLivestreamForm(false);
        loadLivestreams();
      } else {
        const error = await response.json();
        showMsg(`❌ ${error.error || "Failed to schedule livestream"}`);
      }
    } catch (error) {
      console.error("Error:", error);
      showMsg("❌ Error scheduling livestream");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteLivestream = async (livestreamId: number) => {
    if (!confirm("Delete this livestream? This action cannot be undone.")) return;

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/classes/${classId}/livestreams/${livestreamId}`, {
        method: "DELETE",
        credentials: "include",
        headers: getAuthHeaders(),
      });

      if (response.ok) {
        showMsg("✅ Livestream deleted");
        loadLivestreams();
      } else {
        showMsg("❌ Failed to delete livestream");
      }
    } catch (error) {
      console.error("Error:", error);
      showMsg("❌ Error deleting livestream");
    } finally {
      setLoading(false);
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
    const styles: Record<string, { bg: string; color: string; label: string }> = {
      scheduled: { bg: "#e3f2fd", color: "#1976d2", label: "📅 Scheduled" },
      live: { bg: "#fff3e0", color: "#f57c00", label: "🔴 Live" },
      ended: { bg: "#f5f5f5", color: "#999", label: "✅ Ended" },
      cancelled: { bg: "#ffebee", color: "#d32f2f", label: "❌ Cancelled" },
    };
    const style = styles[status] || styles.scheduled;
    return (
      <span
        style={{
          display: "inline-block",
          padding: "4px 12px",
          background: style.bg,
          color: style.color,
          borderRadius: "20px",
          fontSize: "12px",
          fontWeight: "600",
        }}
      >
        {style.label}
      </span>
    );
  };

  return (
    <div style={{ padding: "20px" }}>
      {/* Header */}
      <div style={{ marginBottom: "24px" }}>
        <h3 style={{ margin: "0 0 16px" }}>📚 {className} - Resources & Livestreams</h3>

        {/* Tabs */}
        <div
          style={{
            display: "flex",
            gap: "8px",
            borderBottom: "2px solid #e0e0e0",
            marginBottom: "16px",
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
            📥 Resources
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
            🎥 Livestreams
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
          }}
        >
          {message}
        </div>
      )}

      {/* ==================== RESOURCES TAB ==================== */}
      {tab === "resources" && (
        <div>
          <div style={{ marginBottom: "20px" }}>
            <button
              onClick={() => setShowResourceForm(!showResourceForm)}
              style={{
                padding: "10px 20px",
                background: "#6bb998",
                color: "white",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
                fontWeight: "600",
                fontSize: "14px",
              }}
            >
              {showResourceForm ? "❌ Cancel" : "+ Add Resource"}
            </button>
          </div>

          {/* Add Resource Form */}
          {showResourceForm && (
            <div
              style={{
                background: "#f9f9f9",
                padding: "20px",
                borderRadius: "12px",
                marginBottom: "20px",
                border: "1px solid #e0e0e0",
              }}
            >
              <h4 style={{ marginTop: 0 }}>Add New Resource</h4>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    Resource source *
                  </label>
                  <select
                    value={resourceSource}
                    onChange={(event) => setResourceSource(event.target.value as "upload" | "link")}
                    style={{ width: "100%", padding: "10px", border: "1px solid #ddd", borderRadius: "6px", fontSize: "14px" }}
                  >
                    <option value="upload">Upload a file (up to 100 MB)</option>
                    <option value="link">External HTTP/HTTPS link</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    Title *
                  </label>
                  <input
                    type="text"
                    value={resourceForm.title}
                    onChange={(e) => setResourceForm({ ...resourceForm, title: e.target.value })}
                    placeholder="e.g., Trading Fundamentals PDF"
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {resourceSource === "link" && <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    File Type *
                  </label>
                  <select
                    value={resourceForm.file_type}
                    onChange={(e) =>
                      setResourceForm({
                        ...resourceForm,
                        file_type: e.target.value as ResourceFileType,
                      })
                    }
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                    }}
                  >
                    <option value="pdf">📄 PDF</option>
                    <option value="document">📝 Document</option>
                    <option value="image">🖼️ Image</option>
                    <option value="video">🎥 Video</option>
                    <option value="spreadsheet">📊 Spreadsheet</option>
                    <option value="other">📦 Other</option>
                  </select>
                </div>}

                {resourceSource === "upload" ? (
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                      Resource file *
                    </label>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.odt,.txt,.csv,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.mp4,.webm"
                      onChange={(event) => {
                        const file = event.target.files?.[0] ?? null;
                        setResourceFile(file);
                        if (file) {
                          const fileType = getUploadedResourceType(file);
                          if (fileType) setResourceForm((current) => ({ ...current, file_type: fileType }));
                        }
                      }}
                      style={{
                        width: "100%",
                        padding: "10px",
                        border: "1px solid #ddd",
                        borderRadius: "6px",
                        fontSize: "14px",
                        boxSizing: "border-box",
                      }}
                    />
                    <small style={{ color: "#666" }}>
                      {resourceFile
                        ? `${resourceFile.name} (${(resourceFile.size / (1024 * 1024)).toFixed(2)} MB)`
                        : "Allowed: PDF, Office, text/CSV, images, MP4, and WebM. Maximum 100 MB."}
                    </small>
                  </div>
                ) : <div style={{ gridColumn: "1 / -1" }}>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    File URL *
                  </label>
                  <input
                    type="url"
                    value={resourceForm.file_url}
                    onChange={(e) => setResourceForm({ ...resourceForm, file_url: e.target.value })}
                    placeholder="https://example.com/file.pdf"
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>}

                {resourceSource === "link" && <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    File Size (MB)
                  </label>
                  <input
                    type="number"
                    value={resourceForm.file_size_mb}
                    onChange={(e) => setResourceForm({ ...resourceForm, file_size_mb: e.target.value })}
                    placeholder="0"
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>}

                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <input
                    type="checkbox"
                    checked={resourceForm.is_public}
                    onChange={(e) => setResourceForm({ ...resourceForm, is_public: e.target.checked })}
                    style={{ width: "18px", height: "18px", cursor: "pointer" }}
                  />
                  <label style={{ fontWeight: "600", fontSize: "14px", cursor: "pointer" }}>
                    Public (everyone can access)
                  </label>
                </div>
              </div>

              <div style={{ marginTop: "16px" }}>
                <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                  Description
                </label>
                <textarea
                  value={resourceForm.description}
                  onChange={(e) => setResourceForm({ ...resourceForm, description: e.target.value })}
                  placeholder="Optional description..."
                  style={{
                    width: "100%",
                    padding: "10px",
                    border: "1px solid #ddd",
                    borderRadius: "6px",
                    fontSize: "14px",
                    minHeight: "80px",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div style={{ marginTop: "16px", display: "flex", gap: "10px" }}>
                <button
                  onClick={handleAddResource}
                  disabled={loading}
                  style={{
                    padding: "10px 20px",
                    background: "#6bb998",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    cursor: loading ? "not-allowed" : "pointer",
                    fontWeight: "600",
                    opacity: loading ? 0.6 : 1,
                  }}
                >
                  {loading ? "Adding..." : "Add Resource"}
                </button>
                <button
                  onClick={() => setShowResourceForm(false)}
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

          {/* Resources List */}
          {resources.length === 0 ? (
            <div style={{ textAlign: "center", color: "#999", padding: "40px 20px" }}>
              No resources yet. Add one to get started!
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gap: "12px",
              }}
            >
              {resources.map((resource) => (
                <div
                  key={resource.id}
                  style={{
                    background: "white",
                    border: "1px solid #e0e0e0",
                    borderRadius: "8px",
                    padding: "16px",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
                      <span style={{ fontSize: "24px" }}>{getFileTypeIcon(resource.file_type)}</span>
                      <div>
                        <div style={{ fontWeight: "600", color: "#333" }}>{resource.title}</div>
                        <div style={{ fontSize: "12px", color: "#999" }}>
                          {resource.file_size_mb && `${resource.file_size_mb} MB • `}
                          {resource.download_count} downloads •
                          {resource.is_public ? " 🌐 Public" : " 🔒 Private"}
                        </div>
                      </div>
                    </div>
                    {resource.description && (
                      <div style={{ fontSize: "13px", color: "#666", marginLeft: "36px" }}>
                        {resource.description}
                      </div>
                    )}
                    {editingResourceId === resource.id && (
                      <div style={{ marginTop: "16px", padding: "16px", background: "#f8faf9", borderRadius: "8px", border: "1px solid #dce8e2" }}>
                        <label style={{ display: "block", marginBottom: "10px", fontWeight: "600", fontSize: "13px" }}>
                          Title
                          <input
                            type="text"
                            value={resourceEditForm.title}
                            maxLength={255}
                            onChange={(event) => setResourceEditForm((current) => ({ ...current, title: event.target.value }))}
                            style={{ display: "block", width: "100%", marginTop: "4px", padding: "9px", border: "1px solid #ddd", borderRadius: "6px", boxSizing: "border-box" }}
                          />
                        </label>
                        <label style={{ display: "block", marginBottom: "10px", fontWeight: "600", fontSize: "13px" }}>
                          Description
                          <textarea
                            value={resourceEditForm.description}
                            maxLength={5000}
                            onChange={(event) => setResourceEditForm((current) => ({ ...current, description: event.target.value }))}
                            style={{ display: "block", width: "100%", minHeight: "70px", marginTop: "4px", padding: "9px", border: "1px solid #ddd", borderRadius: "6px", boxSizing: "border-box" }}
                          />
                        </label>
                        <label style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", fontSize: "13px", fontWeight: "600" }}>
                          <input
                            type="checkbox"
                            checked={resourceEditForm.is_public}
                            onChange={(event) => setResourceEditForm((current) => ({ ...current, is_public: event.target.checked }))}
                          />
                          Public resource (anyone can access)
                        </label>
                        <label style={{ display: "block", marginBottom: "12px", fontWeight: "600", fontSize: "13px" }}>
                          Replace file (optional)
                          <input
                            type="file"
                            accept=".pdf,.doc,.docx,.odt,.txt,.csv,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.mp4,.webm"
                            onChange={(event) => setReplacementFile(event.target.files?.[0] ?? null)}
                            style={{ display: "block", width: "100%", marginTop: "4px" }}
                          />
                          <small style={{ fontWeight: "400", color: "#666" }}>
                            {replacementFile
                              ? `${replacementFile.name} (${(replacementFile.size / (1024 * 1024)).toFixed(2)} MB)`
                              : "Leave empty to keep the current file. Maximum 100 MB."}
                          </small>
                        </label>
                        <div style={{ display: "flex", gap: "8px" }}>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => void handleSaveResource(resource)}
                            style={{ padding: "8px 14px", background: "#6bb998", color: "white", border: "none", borderRadius: "6px", cursor: loading ? "wait" : "pointer", fontWeight: "600" }}
                          >
                            {loading ? "Saving..." : "Save changes"}
                          </button>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => { setEditingResourceId(null); setReplacementFile(null); }}
                            style={{ padding: "8px 14px", background: "#eee", color: "#555", border: "none", borderRadius: "6px", cursor: loading ? "wait" : "pointer", fontWeight: "600" }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: "8px", marginLeft: "16px" }}>
                    <button
                      onClick={() => void handlePreviewResource(resource)}
                      style={{
                        padding: "8px 12px",
                        background: "#e3f2fd",
                        color: "#1976d2",
                        border: "none",
                        borderRadius: "6px",
                        cursor: "pointer",
                        fontSize: "12px",
                        fontWeight: "600",
                      }}
                    >
                      Preview
                    </button>
                    <button
                      onClick={() => {
                        if (editingResourceId === resource.id) {
                          setEditingResourceId(null);
                          setReplacementFile(null);
                        } else {
                          beginResourceEdit(resource);
                        }
                      }}
                      disabled={loading}
                      style={{
                        padding: "8px 12px",
                        background: "#e8f5e9",
                        color: "#2e7d32",
                        border: "none",
                        borderRadius: "6px",
                        cursor: loading ? "not-allowed" : "pointer",
                        fontSize: "12px",
                        fontWeight: "600",
                      }}
                    >
                      {editingResourceId === resource.id ? "Close edit" : "Edit"}
                    </button>
                    <button
                      onClick={() => handleDeleteResource(resource.id)}
                      disabled={loading}
                      style={{
                        padding: "8px 12px",
                        background: "#ffebee",
                        color: "#d32f2f",
                        border: "none",
                        borderRadius: "6px",
                        cursor: loading ? "not-allowed" : "pointer",
                        fontSize: "12px",
                        fontWeight: "600",
                        opacity: loading ? 0.6 : 1,
                      }}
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

      {/* ==================== LIVESTREAMS TAB ==================== */}
      {tab === "livestreams" && (
        <div>
          <div style={{ marginBottom: "20px" }}>
            <button
              onClick={() => setShowLivestreamForm(!showLivestreamForm)}
              style={{
                padding: "10px 20px",
                background: "#6bb998",
                color: "white",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
                fontWeight: "600",
                fontSize: "14px",
              }}
            >
              {showLivestreamForm ? "❌ Cancel" : "+ Schedule Livestream"}
            </button>
          </div>

          {/* Schedule Livestream Form */}
          {showLivestreamForm && (
            <div
              style={{
                background: "#f9f9f9",
                padding: "20px",
                borderRadius: "12px",
                marginBottom: "20px",
                border: "1px solid #e0e0e0",
              }}
            >
              <h4 style={{ marginTop: 0 }}>Schedule New Livestream</h4>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    Livestream Title *
                  </label>
                  <input
                    type="text"
                    value={livestreamForm.title}
                    onChange={(e) => setLivestreamForm({ ...livestreamForm, title: e.target.value })}
                    placeholder="e.g., Market Analysis Tutorial"
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    Stream Provider *
                  </label>
                  <select
                    value={livestreamForm.stream_provider}
                    onChange={(e) =>
                      setLivestreamForm({
                        ...livestreamForm,
                        stream_provider: e.target.value as any,
                      })
                    }
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                    }}
                  >
                    <option value="youtube">📺 YouTube</option>
                    <option value="twitch">🎮 Twitch</option>
                    <option value="zoom">👥 Zoom</option>
                    <option value="jitsi">💻 Jitsi</option>
                    <option value="custom">🎯 Custom</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    Start Time *
                  </label>
                  <input
                    type="datetime-local"
                    value={livestreamForm.scheduled_start_at}
                    onChange={(e) =>
                      setLivestreamForm({ ...livestreamForm, scheduled_start_at: e.target.value })
                    }
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    End Time *
                  </label>
                  <input
                    type="datetime-local"
                    value={livestreamForm.scheduled_end_at}
                    onChange={(e) =>
                      setLivestreamForm({ ...livestreamForm, scheduled_end_at: e.target.value })
                    }
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    Stream URL
                  </label>
                  <input
                    type="url"
                    value={livestreamForm.stream_url}
                    onChange={(e) => setLivestreamForm({ ...livestreamForm, stream_url: e.target.value })}
                    placeholder="https://youtube.com/watch?v=..."
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <input
                      type="checkbox"
                      checked={livestreamForm.allow_comments}
                      onChange={(e) =>
                        setLivestreamForm({ ...livestreamForm, allow_comments: e.target.checked })
                      }
                      style={{ width: "18px", height: "18px", cursor: "pointer" }}
                    />
                    <span style={{ fontWeight: "600", fontSize: "14px", cursor: "pointer" }}>Allow Comments</span>
                  </label>
                </div>

                <div>
                  <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <input
                      type="checkbox"
                      checked={livestreamForm.allow_q_and_a}
                      onChange={(e) =>
                        setLivestreamForm({ ...livestreamForm, allow_q_and_a: e.target.checked })
                      }
                      style={{ width: "18px", height: "18px", cursor: "pointer" }}
                    />
                    <span style={{ fontWeight: "600", fontSize: "14px", cursor: "pointer" }}>Allow Q&A</span>
                  </label>
                </div>

                <div>
                  <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <input
                      type="checkbox"
                      checked={livestreamForm.is_public}
                      onChange={(e) =>
                        setLivestreamForm({ ...livestreamForm, is_public: e.target.checked })
                      }
                      style={{ width: "18px", height: "18px", cursor: "pointer" }}
                    />
                    <span style={{ fontWeight: "600", fontSize: "14px", cursor: "pointer" }}>Public</span>
                  </label>
                </div>
              </div>

              <div style={{ marginTop: "16px" }}>
                <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                  Description
                </label>
                <textarea
                  value={livestreamForm.description}
                  onChange={(e) =>
                    setLivestreamForm({ ...livestreamForm, description: e.target.value })
                  }
                  placeholder="What will this livestream cover?..."
                  style={{
                    width: "100%",
                    padding: "10px",
                    border: "1px solid #ddd",
                    borderRadius: "6px",
                    fontSize: "14px",
                    minHeight: "80px",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div style={{ marginTop: "16px", display: "flex", gap: "10px" }}>
                <button
                  onClick={handleAddLivestream}
                  disabled={loading}
                  style={{
                    padding: "10px 20px",
                    background: "#6bb998",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    cursor: loading ? "not-allowed" : "pointer",
                    fontWeight: "600",
                    opacity: loading ? 0.6 : 1,
                  }}
                >
                  {loading ? "Scheduling..." : "Schedule Livestream"}
                </button>
                <button
                  onClick={() => setShowLivestreamForm(false)}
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

          {/* Livestreams List */}
          {livestreams.length === 0 ? (
            <div style={{ textAlign: "center", color: "#999", padding: "40px 20px" }}>
              No livestreams scheduled yet. Schedule one to get started!
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gap: "12px",
              }}
            >
              {livestreams.map((stream) => {
                const startDate = new Date(stream.scheduled_start_at);
                const endDate = new Date(stream.scheduled_end_at);
                const now = new Date();
                const isUpcoming = startDate > now;
                const isLive = startDate <= now && endDate > now;
                const isEnded = endDate <= now;

                return (
                  <div
                    key={stream.id}
                    style={{
                      background: "white",
                      border: "1px solid #e0e0e0",
                      borderRadius: "8px",
                      padding: "16px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
                          <span style={{ fontSize: "24px" }}>🎥</span>
                          <div>
                            <div style={{ fontWeight: "600", color: "#333", fontSize: "16px" }}>
                              {stream.title}
                            </div>
                            <div style={{ fontSize: "12px", color: "#999", marginTop: "4px" }}>
                              {startDate.toLocaleDateString()} at {startDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                              {" → "}
                              {endDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </div>
                          </div>
                        </div>

                        {stream.description && (
                          <div style={{ fontSize: "13px", color: "#666", marginLeft: "36px", marginBottom: "8px" }}>
                            {stream.description}
                          </div>
                        )}

                        <div style={{ display: "flex", gap: "8px", marginLeft: "36px" }}>
                          {getStreamStatusBadge(isLive ? "live" : isEnded ? "ended" : "scheduled")}
                          <span
                            style={{
                              display: "inline-block",
                              padding: "4px 12px",
                              background: "#f0f0f0",
                              color: "#666",
                              borderRadius: "20px",
                              fontSize: "12px",
                              fontWeight: "600",
                            }}
                          >
                            {stream.stream_provider === "youtube" && "📺 YouTube"}
                            {stream.stream_provider === "twitch" && "🎮 Twitch"}
                            {stream.stream_provider === "zoom" && "👥 Zoom"}
                            {stream.stream_provider === "jitsi" && "💻 Jitsi"}
                            {stream.stream_provider === "custom" && "🎯 Custom"}
                          </span>
                          {stream.is_public && (
                            <span
                              style={{
                                display: "inline-block",
                                padding: "4px 12px",
                                background: "#e8f5e9",
                                color: "#2e7d32",
                                borderRadius: "20px",
                                fontSize: "12px",
                                fontWeight: "600",
                              }}
                            >
                              🌐 Public
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginLeft: "16px" }}>
                        {stream.stream_url && (
                          <button
                            onClick={() => window.open(stream.stream_url, "_blank")}
                            style={{
                              padding: "8px 12px",
                              background: "#e3f2fd",
                              color: "#1976d2",
                              border: "none",
                              borderRadius: "6px",
                              cursor: "pointer",
                              fontSize: "12px",
                              fontWeight: "600",
                              whiteSpace: "nowrap",
                            }}
                          >
                            Join
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteLivestream(stream.id)}
                          disabled={loading}
                          style={{
                            padding: "8px 12px",
                            background: "#ffebee",
                            color: "#d32f2f",
                            border: "none",
                            borderRadius: "6px",
                            cursor: loading ? "not-allowed" : "pointer",
                            fontSize: "12px",
                            fontWeight: "600",
                            opacity: loading ? 0.6 : 1,
                          }}
                        >
                          Delete
                        </button>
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
