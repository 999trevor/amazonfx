import { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

interface Post {
  id: number;
  content: string;
  post_type: string;
  user_name: string;
  user_email: string;
  created_at: string;
  is_pinned: boolean;
  is_reported: boolean;
  report_count: number;
  reaction_count: number;
  comment_count: number;
  moderation_status: string;
  moderation_notes?: string;
}

interface BannedUser {
  id: number;
  user_id: number;
  user_name: string;
  user_email: string;
  reason: string;
  banned_at: string;
  expires_at: string | null;
  banned_by_name: string;
}

export function CommunityManagement() {
  const [view, setView] = useState<"posts" | "reported" | "banned" | "logs">("posts");
  const [posts, setPosts] = useState<Post[]>([]);
  const [bannedUsers, setBannedUsers] = useState<BannedUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");

  // Modals
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showBanModal, setShowBanModal] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [editContent, setEditContent] = useState("");
  const [showEditModal, setShowEditModal] = useState(false);
  const [banUserId, setBanUserId] = useState("");
  const [banReason, setBanReason] = useState("");
  const [banExpires, setBanExpires] = useState("");

  useEffect(() => {
    if (view === "posts") loadPosts();
    if (view === "banned") loadBannedUsers();
  }, [view, statusFilter]);

  async function loadPosts() {
    setLoading(true);
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("authToken");
      const res = await fetch(`${API_URL}/api/admin/community/posts?status=${statusFilter}`, {
        headers: { "Authorization": `Bearer ${token}` },
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setPosts(data.posts || []);
      }
    } catch (error) {
      console.error("Error loading posts:", error);
    }
    setLoading(false);
  }

  async function loadBannedUsers() {
    setLoading(true);
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("authToken");
      const res = await fetch(`${API_URL}/api/admin/community/banned-users`, {
        headers: { "Authorization": `Bearer ${token}` },
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setBannedUsers(data.bans || []);
      }
    } catch (error) {
      console.error("Error loading banned users:", error);
    }
    setLoading(false);
  }

  async function deletePost() {
    if (!selectedPost) return;
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("authToken");
      const res = await fetch(`${API_URL}/api/admin/community/posts/${selectedPost.id}`, {
        method: "DELETE",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        credentials: "include",
        body: JSON.stringify({ reason: "Admin deletion" })
      });
      if (res.ok) {
        alert("✅ Post deleted");
        setSelectedPost(null);
        loadPosts();
      }
    } catch (error) {
      alert("❌ Failed to delete post");
    }
  }

  async function approvePost() {
    if (!selectedPost) return;
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("authToken");
      const res = await fetch(`${API_URL}/api/admin/community/posts/${selectedPost.id}/approve`, {
        method: "PUT",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        credentials: "include",
        body: JSON.stringify({ notes: "Approved by admin" })
      });
      if (res.ok) {
        alert("✅ Post approved");
        setSelectedPost(null);
        loadPosts();
      }
    } catch (error) {
      alert("❌ Failed to approve post");
    }
  }

  async function rejectPost() {
    if (!selectedPost || !rejectReason) {
      alert("Please provide a rejection reason");
      return;
    }
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("authToken");
      const res = await fetch(`${API_URL}/api/admin/community/posts/${selectedPost.id}/reject`, {
        method: "PUT",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        credentials: "include",
        body: JSON.stringify({ reason: rejectReason })
      });
      if (res.ok) {
        alert("✅ Post rejected");
        setShowRejectModal(false);
        setRejectReason("");
        setSelectedPost(null);
        loadPosts();
      }
    } catch (error) {
      alert("❌ Failed to reject post");
    }
  }

  async function pinPost() {
    if (!selectedPost) return;
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("authToken");
      const res = await fetch(`${API_URL}/api/admin/community/posts/${selectedPost.id}/pin`, {
        method: "PUT",
        headers: { "Authorization": `Bearer ${token}` },
        credentials: "include",
      });
      if (res.ok) {
        alert("✅ Post pinned");
        loadPosts();
      }
    } catch (error) {
      alert("❌ Failed to pin post");
    }
  }

  async function unpinPost() {
    if (!selectedPost) return;
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("authToken");
      const res = await fetch(`${API_URL}/api/admin/community/posts/${selectedPost.id}/unpin`, {
        method: "PUT",
        headers: { "Authorization": `Bearer ${token}` },
        credentials: "include",
      });
      if (res.ok) {
        alert("✅ Post unpinned");
        loadPosts();
      }
    } catch (error) {
      alert("❌ Failed to unpin post");
    }
  }

  async function editPost() {
    if (!selectedPost || !editContent.trim()) {
      alert("Please enter new content");
      return;
    }
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("authToken");
      const res = await fetch(`${API_URL}/api/admin/community/posts/${selectedPost.id}/edit`, {
        method: "PUT",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        credentials: "include",
        body: JSON.stringify({ content: editContent, reason: "Admin edit" })
      });
      if (res.ok) {
        alert("✅ Post edited");
        setShowEditModal(false);
        setEditContent("");
        loadPosts();
      }
    } catch (error) {
      alert("❌ Failed to edit post");
    }
  }

  async function banUser() {
    if (!banUserId || !banReason) {
      alert("Please enter user ID and reason");
      return;
    }
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("authToken");
      const res = await fetch(`${API_URL}/api/admin/community/ban-user`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        credentials: "include",
        body: JSON.stringify({
          userId: parseInt(banUserId),
          reason: banReason,
          expiresIn: banExpires ? parseInt(banExpires) : null
        })
      });
      if (res.ok) {
        alert("✅ User banned");
        setShowBanModal(false);
        setBanUserId("");
        setBanReason("");
        setBanExpires("");
        loadBannedUsers();
      }
    } catch (error) {
      alert("❌ Failed to ban user");
    }
  }

  async function unbanUser(userId: number) {
    if (!confirm("Unban this user?")) return;
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("authToken");
      const res = await fetch(`${API_URL}/api/admin/community/ban-user/${userId}`, {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${token}` },
        credentials: "include",
      });
      if (res.ok) {
        alert("✅ User unbanned");
        loadBannedUsers();
      }
    } catch (error) {
      alert("❌ Failed to unban user");
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-purple-600 to-purple-700 rounded-lg p-8 text-white">
        <h2 className="text-3xl font-bold mb-2">💬 Community Management</h2>
        <p className="text-purple-100">Manage posts, reports, bans, and moderation</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200">
        <button
          onClick={() => setView("posts")}
          className={`pb-3 px-2 font-semibold transition ${
            view === "posts"
              ? "text-purple-600 border-b-2 border-purple-600"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          📝 All Posts
        </button>
        <button
          onClick={() => setView("reported")}
          className={`pb-3 px-2 font-semibold transition ${
            view === "reported"
              ? "text-purple-600 border-b-2 border-purple-600"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          🚩 Reported
        </button>
        <button
          onClick={() => setView("banned")}
          className={`pb-3 px-2 font-semibold transition ${
            view === "banned"
              ? "text-purple-600 border-b-2 border-purple-600"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          🚫 Banned Users
        </button>
      </div>

      {/* Posts View */}
      {view === "posts" && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <button
              onClick={() => setStatusFilter("all")}
              className={`px-4 py-2 rounded ${statusFilter === "all" ? "bg-purple-600 text-white" : "bg-gray-200"}`}
            >
              All
            </button>
            <button
              onClick={() => setStatusFilter("pending")}
              className={`px-4 py-2 rounded ${statusFilter === "pending" ? "bg-yellow-600 text-white" : "bg-gray-200"}`}
            >
              Pending
            </button>
            <button
              onClick={() => setStatusFilter("approved")}
              className={`px-4 py-2 rounded ${statusFilter === "approved" ? "bg-green-600 text-white" : "bg-gray-200"}`}
            >
              Approved
            </button>
            <button
              onClick={() => setStatusFilter("rejected")}
              className={`px-4 py-2 rounded ${statusFilter === "rejected" ? "bg-red-600 text-white" : "bg-gray-200"}`}
            >
              Rejected
            </button>
          </div>

          {loading ? (
            <div className="text-center py-8">Loading posts...</div>
          ) : posts.length === 0 ? (
            <div className="text-center py-8 text-gray-500">No posts found</div>
          ) : (
            <div className="space-y-3">
              {posts.map((post) => (
                <div key={post.id} className="bg-white border border-gray-200 rounded-lg p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        {post.is_pinned && <span className="bg-purple-100 text-purple-700 px-2 py-1 rounded text-xs">📌 PINNED</span>}
                        <span className={`px-2 py-1 rounded text-xs font-bold ${
                          post.moderation_status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                          post.moderation_status === 'approved' ? 'bg-green-100 text-green-700' :
                          'bg-red-100 text-red-700'
                        }`}>
                          {post.moderation_status.toUpperCase()}
                        </span>
                        {post.is_reported && <span className="bg-red-100 text-red-700 px-2 py-1 rounded text-xs">🚩 REPORTED ({post.report_count})</span>}
                      </div>
                      <p className="text-gray-800 mb-2">{post.content.substring(0, 100)}...</p>
                      <div className="text-sm text-gray-600">
                        <span>👤 {post.user_name} ({post.user_email})</span>
                        <span className="mx-2">•</span>
                        <span>📅 {new Date(post.created_at).toLocaleDateString()}</span>
                        <span className="mx-2">•</span>
                        <span>💬 {post.comment_count} comments</span>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedPost(post);
                        setEditContent(post.content);
                      }}
                      className="text-purple-600 hover:text-purple-700 font-semibold"
                    >
                      Manage
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Banned Users View */}
      {view === "banned" && (
        <div className="space-y-4">
          <button
            onClick={() => setShowBanModal(true)}
            className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded font-bold"
          >
            + Ban User
          </button>

          {loading ? (
            <div className="text-center py-8">Loading banned users...</div>
          ) : bannedUsers.length === 0 ? (
            <div className="text-center py-8 text-gray-500">No banned users</div>
          ) : (
            <div className="space-y-3">
              {bannedUsers.map((ban) => (
                <div key={ban.id} className="bg-white border border-gray-200 rounded-lg p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="font-bold text-gray-900">{ban.user_name}</h3>
                      <p className="text-sm text-gray-600">{ban.user_email}</p>
                      <p className="text-sm text-gray-700 mt-2">Reason: {ban.reason}</p>
                      <p className="text-sm text-gray-600">
                        Banned by {ban.banned_by_name} on {new Date(ban.banned_at).toLocaleDateString()}
                        {ban.expires_at && ` (Expires: ${new Date(ban.expires_at).toLocaleDateString()})`}
                      </p>
                    </div>
                    <button
                      onClick={() => unbanUser(ban.user_id)}
                      className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded font-semibold"
                    >
                      Unban
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Selected Post Modal */}
      {selectedPost && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl max-h-[80vh] overflow-y-auto">
            <h3 className="text-2xl font-bold mb-4">Post Management</h3>
            
            <div className="bg-gray-100 p-4 rounded mb-4">
              <p className="text-gray-800">{selectedPost.content}</p>
              <p className="text-sm text-gray-600 mt-2">By {selectedPost.user_name}</p>
            </div>

            <div className="space-y-3 mb-6">
              <button
                onClick={approvePost}
                className="w-full bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded font-semibold"
              >
                ✅ Approve
              </button>
              <button
                onClick={() => setShowRejectModal(true)}
                className="w-full bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded font-semibold"
              >
                ❌ Reject
              </button>
              <button
                onClick={deletePost}
                className="w-full bg-red-800 hover:bg-red-900 text-white px-4 py-2 rounded font-semibold"
              >
                🗑️ Delete
              </button>
              <button
                onClick={selectedPost.is_pinned ? unpinPost : pinPost}
                className={`w-full px-4 py-2 rounded font-semibold text-white ${
                  selectedPost.is_pinned
                    ? "bg-gray-600 hover:bg-gray-700"
                    : "bg-purple-600 hover:bg-purple-700"
                }`}
              >
                {selectedPost.is_pinned ? "📍 Unpin" : "📌 Pin"}
              </button>
              <button
                onClick={() => setShowEditModal(true)}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded font-semibold"
              >
                ✏️ Edit
              </button>
            </div>

            <button
              onClick={() => setSelectedPost(null)}
              className="w-full bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md">
            <h3 className="text-xl font-bold mb-4">Reject Post</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for rejection..."
              className="w-full border border-gray-300 rounded p-3 mb-4 h-24"
            />
            <div className="flex gap-3">
              <button
                onClick={rejectPost}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded font-semibold"
              >
                Reject
              </button>
              <button
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectReason("");
                }}
                className="flex-1 bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {showEditModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md">
            <h3 className="text-xl font-bold mb-4">Edit Post</h3>
            <textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="w-full border border-gray-300 rounded p-3 mb-4 h-24"
            />
            <div className="flex gap-3">
              <button
                onClick={editPost}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded font-semibold"
              >
                Save
              </button>
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setEditContent("");
                }}
                className="flex-1 bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ban Modal */}
      {showBanModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md">
            <h3 className="text-xl font-bold mb-4">Ban User from Posting</h3>
            <input
              type="number"
              value={banUserId}
              onChange={(e) => setBanUserId(e.target.value)}
              placeholder="User ID"
              className="w-full border border-gray-300 rounded p-3 mb-3"
            />
            <input
              type="text"
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="Reason for ban"
              className="w-full border border-gray-300 rounded p-3 mb-3"
            />
            <input
              type="number"
              value={banExpires}
              onChange={(e) => setBanExpires(e.target.value)}
              placeholder="Expires in days (optional)"
              className="w-full border border-gray-300 rounded p-3 mb-4"
            />
            <div className="flex gap-3">
              <button
                onClick={banUser}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded font-semibold"
              >
                Ban
              </button>
              <button
                onClick={() => {
                  setShowBanModal(false);
                  setBanUserId("");
                  setBanReason("");
                  setBanExpires("");
                }}
                className="flex-1 bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
