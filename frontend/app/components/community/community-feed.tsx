import { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

interface Post {
  id: number;
  content: string;
  post_type: string;
  image_url?: string;
  created_at: string;
  user_id: number;
  user_name: string;
  reaction_count: number;
  comment_count: number;
}

interface Comment {
  id: number;
  content: string;
  created_at: string;
  user_id: number;
  user_name: string;
}

export function CommunityFeed() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [hasMorePosts, setHasMorePosts] = useState(false);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const [feedError, setFeedError] = useState("");
  const [failedAppend, setFailedAppend] = useState(false);
  const [newPost, setNewPost] = useState("");
  const [postType, setPostType] = useState("text");
  const [imageUrl, setImageUrl] = useState("");
  const [showComments, setShowComments] = useState<number | null>(null);
  const [comments, setComments] = useState<Record<number, Comment[]>>({});
  const [newComment, setNewComment] = useState<Record<number, string>>({});
  const [showReportModal, setShowReportModal] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState("spam");
  const [reportDescription, setReportDescription] = useState("");

  useEffect(() => {
    fetchPosts();
  }, []);

  const fetchPosts = async (offset = 0, append = false) => {
    try {
      setFeedError("");
      if (append) setLoadingMorePosts(true);
      const response = await fetch(`${API_URL}/api/community/posts?limit=20&offset=${offset}`, { credentials: "include" });
      if (!response.ok) throw new Error("Could not load community posts.");
      const data = await response.json() as {
        posts?: Post[];
        pagination?: { has_more?: boolean };
      };
      const nextPosts = data.posts ?? [];
      setPosts((current) => {
        if (!append) return nextPosts;
        const existingIds = new Set(current.map((post) => post.id));
        return [...current, ...nextPosts.filter((post) => !existingIds.has(post.id))];
      });
      setHasMorePosts(Boolean(data.pagination?.has_more));
      setFailedAppend(false);
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : "Could not load community posts.");
      setFailedAppend(append);
      console.error("Failed to fetch posts:", error);
    } finally {
      if (append) setLoadingMorePosts(false);
    }
  };

  const loadMorePosts = () => {
    if (loadingMorePosts) return;
    if (feedError) void fetchPosts(failedAppend ? posts.length : 0, failedAppend);
    else if (hasMorePosts) void fetchPosts(posts.length, true);
  };

  const createPost = async () => {
    if (!newPost.trim()) {
      alert("Post content cannot be empty");
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/community/posts`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content: newPost,
          postType,
          imageUrl: imageUrl || undefined
        })
      });

      if (response.ok) {
        setNewPost("");
        setImageUrl("");
        fetchPosts();
        alert("Post created successfully!");
      } else {
        const result = await response.json() as { error?: string };
        alert(result.error ?? "Could not create your post.");
      }
    } catch (error) {
      console.error("Failed to create post:", error);
    }
  };

  const reactToPost = async (postId: number) => {
    try {
      const response = await fetch(`${API_URL}/api/community/posts/${postId}/react`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ reactionType: "like" })
      });
      if (!response.ok) throw new Error("Could not react to this post.");
      fetchPosts();
    } catch (error) {
      console.error("Failed to react:", error);
    }
  };

  const fetchComments = async (postId: number) => {
    try {
      const response = await fetch(`${API_URL}/api/community/posts/${postId}/comments`, { credentials: "include" });
      if (!response.ok) throw new Error("Could not load comments.");
      const data = await response.json();
      setComments(prev => ({ ...prev, [postId]: data.comments ?? [] }));
      setShowComments(postId);
    } catch (error) {
      console.error("Failed to fetch comments:", error);
    }
  };

  const addComment = async (postId: number) => {
    const content = newComment[postId];
    if (!content?.trim()) return;

    try {
      const response = await fetch(`${API_URL}/api/community/posts/${postId}/comments`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ content })
      });
      if (!response.ok) throw new Error("Could not add your comment.");
      
      setNewComment(prev => ({ ...prev, [postId]: "" }));
      fetchComments(postId);
      fetchPosts();
    } catch (error) {
      console.error("Failed to add comment:", error);
    }
  };

  const bookmarkPost = async (postId: number) => {
    try {
      const response = await fetch(`${API_URL}/api/community/posts/${postId}/bookmark`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) throw new Error("Could not bookmark this post.");
      alert("Post bookmarked!");
    } catch (error) {
      console.error("Failed to bookmark:", error);
    }
  };

  const reportPost = async (postId: number) => {
    try {
      const response = await fetch(`${API_URL}/api/community/posts/${postId}/report`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reason: reportReason,
          description: reportDescription
        })
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        throw new Error(result.error ?? "Could not report this post.");
      }
      
      setShowReportModal(null);
      setReportDescription("");
      alert("Post reported. Thank you for helping keep the community safe.");
    } catch (error) {
      console.error("Failed to report:", error);
    }
  };

  const getPostTypeIcon = (type: string) => {
    const icons: Record<string, string> = {
      text: "Discussion",
      analysis: "Analysis",
      question: "Question",
      lesson: "Lesson",
      resource: "Resource"
    };
    return icons[type] || "Discussion";
  };

  const getPostTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      text: "#d4a574",
      analysis: "#4CAF50",
      question: "#2196F3",
      lesson: "#FF9800",
      resource: "#9C27B0"
    };
    return colors[type] || "#d4a574";
  };

  return (
    <div className="community-feed-page">
      <div className="community-feed-shell">
        {/* Header */}
        <h1 style={{
          fontSize: "36px",
          fontWeight: "900",
          color: "#fff",
          marginBottom: "8px",
          letterSpacing: "-1px"
        }}>
          Community feed
        </h1>
        <p style={{ fontSize: "16px", color: "#999", marginBottom: "40px" }}>
          Share insights, ask questions, and learn from fellow traders
        </p>

        {/* Create Post Section */}
        <div className="community-composer" style={{
          background: "#0a0a0a",
          border: "2px solid #d4a574",
          borderRadius: "12px",
          padding: "24px",
          marginBottom: "32px"
        }}>
          <h3 style={{ color: "#d4a574", fontSize: "18px", marginBottom: "16px", fontWeight: "800" }}>
            CREATE POST
          </h3>
          
          {/* Post Type Selector */}
          <div style={{ display: "flex", gap: "8px", marginBottom: "16px", flexWrap: "wrap" }}>
            {[
              { value: "text", label: "Text", color: "#d4a574" },
              { value: "analysis", label: "Analysis", color: "#4CAF50" },
              { value: "question", label: "Question", color: "#2196F3" },
              { value: "lesson", label: "Lesson", color: "#FF9800" },
              { value: "resource", label: "Resource", color: "#9C27B0" }
            ].map(type => (
              <button
                key={type.value}
                onClick={() => setPostType(type.value)}
                style={{
                  padding: "8px 16px",
                  background: postType === type.value ? type.color : "#1a1a1a",
                  border: `2px solid ${type.color}`,
                  borderRadius: "6px",
                  color: "#fff",
                  fontSize: "12px",
                  fontWeight: "700",
                  cursor: "pointer",
                  transition: "all 0.2s"
                }}
              >
                {type.label}
              </button>
            ))}
          </div>

          <textarea
            value={newPost}
            onChange={(e) => setNewPost(e.target.value)}
            placeholder="Share your thoughts, analysis, or questions..."
            style={{
              width: "100%",
              minHeight: "120px",
              padding: "16px",
              background: "#1a1a1a",
              border: "2px solid #333",
              borderRadius: "8px",
              color: "#fff",
              fontSize: "14px",
              fontFamily: "inherit",
              resize: "vertical",
              marginBottom: "12px",
              outline: "none"
            }}
          />

          <input
            type="text"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="Image URL (optional)"
            style={{
              width: "100%",
              padding: "12px 16px",
              background: "#1a1a1a",
              border: "2px solid #333",
              borderRadius: "8px",
              color: "#fff",
              fontSize: "14px",
              marginBottom: "16px",
              outline: "none"
            }}
          />

          <button
            onClick={createPost}
            style={{
              padding: "12px 32px",
              background: "linear-gradient(135deg, #d4a574 0%, #c89d5d 100%)",
              border: "none",
              borderRadius: "8px",
              color: "#000",
              fontSize: "14px",
              fontWeight: "800",
              cursor: "pointer",
              transition: "all 0.3s",
              boxShadow: "0 4px 12px rgba(212, 165, 116, 0.3)"
            }}
          >
            PUBLISH POST
          </button>
        </div>

        {/* Posts Feed */}
        <div className="community-post-list" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {posts.map(post => (
            <div className="community-post-card" key={post.id} style={{
              background: "#0a0a0a",
              border: "2px solid #222",
              borderRadius: "12px",
              padding: "24px",
              transition: "all 0.3s"
            }}>
              {/* Post Header */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div style={{
                    width: "40px",
                    height: "40px",
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #d4a574, #c89d5d)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "18px",
                    fontWeight: "800",
                    color: "#000"
                  }}>
                    {post.user_name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ color: "#fff", fontWeight: "700", fontSize: "14px" }}>
                      {post.user_name}
                    </div>
                    <div style={{ color: "#666", fontSize: "12px" }}>
                      {new Date(post.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>
                
                <div style={{
                  padding: "4px 12px",
                  background: getPostTypeColor(post.post_type) + "20",
                  border: `1px solid ${getPostTypeColor(post.post_type)}`,
                  borderRadius: "12px",
                  fontSize: "12px",
                  color: getPostTypeColor(post.post_type),
                  fontWeight: "700"
                }}>
                  {getPostTypeIcon(post.post_type)} {post.post_type.toUpperCase()}
                </div>
              </div>

              {/* Post Content */}
              <p style={{
                color: "#ccc",
                fontSize: "15px",
                lineHeight: "1.6",
                marginBottom: "16px",
                whiteSpace: "pre-wrap"
              }}>
                {post.content}
              </p>

              {/* Post Image */}
              {post.image_url && (
                <img
                  src={post.image_url}
                  alt="Post attachment"
                  style={{
                    width: "100%",
                    maxHeight: "400px",
                    objectFit: "cover",
                    borderRadius: "8px",
                    marginBottom: "16px"
                  }}
                />
              )}

              {/* Post Actions */}
              <div style={{
                display: "flex",
                gap: "16px",
                paddingTop: "16px",
                borderTop: "1px solid #222"
              }}>
                <button
                  onClick={() => reactToPost(post.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    background: "transparent",
                    border: "none",
                    color: "#d4a574",
                    fontSize: "14px",
                    cursor: "pointer",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    transition: "all 0.2s",
                    fontWeight: "600"
                  }}
                >
                  React · {post.reaction_count}
                </button>
                
                <button
                  onClick={() => fetchComments(post.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    background: "transparent",
                    border: "none",
                    color: "#999",
                    fontSize: "14px",
                    cursor: "pointer",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    transition: "all 0.2s",
                    fontWeight: "600"
                  }}
                >
                  Comments · {post.comment_count}
                </button>
                
                <button
                  onClick={() => bookmarkPost(post.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    background: "transparent",
                    border: "none",
                    color: "#999",
                    fontSize: "14px",
                    cursor: "pointer",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    transition: "all 0.2s",
                    fontWeight: "600"
                  }}
                >
                  Bookmark
                </button>
                
                <button
                  onClick={() => setShowReportModal(post.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    background: "transparent",
                    border: "none",
                    color: "#f44336",
                    fontSize: "14px",
                    cursor: "pointer",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    transition: "all 0.2s",
                    fontWeight: "600",
                    marginLeft: "auto"
                  }}
                >
                  Report
                </button>
              </div>

              {/* Comments Section */}
              {showComments === post.id && (
                <div style={{
                  marginTop: "20px",
                  paddingTop: "20px",
                  borderTop: "1px solid #222"
                }}>
                  <h4 style={{ color: "#d4a574", fontSize: "14px", marginBottom: "16px", fontWeight: "800" }}>
                    COMMENTS
                  </h4>
                  
                  {/* Add Comment */}
                  <div style={{ display: "flex", gap: "12px", marginBottom: "16px" }}>
                    <input
                      type="text"
                      value={newComment[post.id] || ""}
                      onChange={(e) => setNewComment(prev => ({ ...prev, [post.id]: e.target.value }))}
                      placeholder="Write a comment..."
                      style={{
                        flex: 1,
                        padding: "10px 16px",
                        background: "#1a1a1a",
                        border: "2px solid #333",
                        borderRadius: "8px",
                        color: "#fff",
                        fontSize: "14px",
                        outline: "none"
                      }}
                      onKeyPress={(e) => {
                        if (e.key === 'Enter') addComment(post.id);
                      }}
                    />
                    <button
                      onClick={() => addComment(post.id)}
                      style={{
                        padding: "10px 20px",
                        background: "#d4a574",
                        border: "none",
                        borderRadius: "8px",
                        color: "#000",
                        fontSize: "14px",
                        fontWeight: "700",
                        cursor: "pointer"
                      }}
                    >
                      Post
                    </button>
                  </div>

                  {/* Comments List */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {comments[post.id]?.map(comment => (
                      <div key={comment.id} style={{
                        padding: "12px",
                        background: "#1a1a1a",
                        borderRadius: "8px"
                      }}>
                        <div style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          marginBottom: "8px"
                        }}>
                          <div style={{
                            width: "24px",
                            height: "24px",
                            borderRadius: "50%",
                            background: "#d4a574",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "12px",
                            fontWeight: "800",
                            color: "#000"
                          }}>
                            {comment.user_name.charAt(0).toUpperCase()}
                          </div>
                          <span style={{ color: "#d4a574", fontSize: "13px", fontWeight: "600" }}>
                            {comment.user_name}
                          </span>
                          <span style={{ color: "#666", fontSize: "11px" }}>
                            {new Date(comment.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        <p style={{
                          color: "#ccc",
                          fontSize: "14px",
                          lineHeight: "1.5",
                          margin: 0
                        }}>
                          {comment.content}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        {feedError && <p role="alert" style={{ color: "#fca5a5" }}>{feedError}</p>}
        {(hasMorePosts || feedError) && (
          <button
            type="button"
            onClick={loadMorePosts}
            disabled={loadingMorePosts}
            style={{
              alignSelf: "center",
              padding: "10px 18px",
              border: "1px solid #444",
              borderRadius: "8px",
              background: "#111",
              color: "#d4a574",
              cursor: loadingMorePosts ? "wait" : "pointer",
              opacity: loadingMorePosts ? 0.65 : 1,
            }}
          >
            {loadingMorePosts ? "Loading posts..." : feedError ? "Retry loading posts" : "Load more posts"}
          </button>
        )}

        {/* Report Modal */}
        {showReportModal && (
          <div style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.9)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "20px"
          }}
          onClick={() => setShowReportModal(null)}
          >
            <div style={{
              background: "#0a0a0a",
              border: "3px solid #f44336",
              borderRadius: "12px",
              padding: "32px",
              maxWidth: "500px",
              width: "100%"
            }}
            onClick={(e) => e.stopPropagation()}
            >
              <h3 style={{ color: "#f44336", fontSize: "20px", marginBottom: "20px", fontWeight: "800" }}>
                Report post
              </h3>
              
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                style={{
                  width: "100%",
                  padding: "12px",
                  background: "#1a1a1a",
                  border: "2px solid #333",
                  borderRadius: "8px",
                  color: "#fff",
                  fontSize: "14px",
                  marginBottom: "16px",
                  outline: "none"
                }}
              >
                <option value="spam">Spam</option>
                <option value="misleading">Misleading Information</option>
                <option value="inappropriate">Inappropriate Content</option>
                <option value="scam">Scam or Fraud</option>
                <option value="other">Other</option>
              </select>

              <textarea
                value={reportDescription}
                onChange={(e) => setReportDescription(e.target.value)}
                placeholder="Additional details (optional)..."
                style={{
                  width: "100%",
                  minHeight: "100px",
                  padding: "12px",
                  background: "#1a1a1a",
                  border: "2px solid #333",
                  borderRadius: "8px",
                  color: "#fff",
                  fontSize: "14px",
                  fontFamily: "inherit",
                  resize: "vertical",
                  marginBottom: "20px",
                  outline: "none"
                }}
              />

              <div style={{ display: "flex", gap: "12px" }}>
                <button
                  onClick={() => setShowReportModal(null)}
                  style={{
                    flex: 1,
                    padding: "12px",
                    background: "transparent",
                    border: "2px solid #666",
                    borderRadius: "8px",
                    color: "#666",
                    fontSize: "14px",
                    fontWeight: "700",
                    cursor: "pointer"
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={() => reportPost(showReportModal)}
                  style={{
                    flex: 1,
                    padding: "12px",
                    background: "#f44336",
                    border: "none",
                    borderRadius: "8px",
                    color: "#fff",
                    fontSize: "14px",
                    fontWeight: "700",
                    cursor: "pointer"
                  }}
                >
                  Submit Report
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
