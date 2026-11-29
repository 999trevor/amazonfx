import React, { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";

interface UserRecommendation {
  id: number;
  recommended_user_id: number;
  recommended_name: string;
  recommendation_type: "follow" | "collaborate" | "mentor";
  score: number;
  reason: string;
  clicked_at: string | null;
}

interface ContentRecommendation {
  id: number;
  content_type: "thread" | "reply" | "topic";
  content_id: number;
  recommendation_score: number;
  reason: string;
  clicked_at: string | null;
}

export function Recommendations() {
  const [userRecs, setUserRecs] = useState<UserRecommendation[]>([]);
  const [contentRecs, setContentRecs] = useState<ContentRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"users" | "content">("users");

  const sessionFetch = (input: RequestInfo | URL, init?: RequestInit) =>
    fetch(input, { ...init, credentials: "include" });

  useEffect(() => {
    fetchRecommendations();
  }, []);

  async function fetchRecommendations() {
    try {
      const token = localStorage.getItem("token");
      const [userRes, contentRes] = await Promise.all([
        sessionFetch(`${API_URL}/api/analytics/recommendations/users`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        sessionFetch(`${API_URL}/api/analytics/recommendations/content`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      const userData = await userRes.json();
      const contentData = await contentRes.json();

      setUserRecs(userData.recommendations || []);
      setContentRecs(contentData.recommendations || []);
      setLoading(false);
    } catch (error) {
      console.error("Error fetching recommendations:", error);
    }
  }

  async function trackClick(type: "user" | "content", id: number) {
    try {
      const token = localStorage.getItem("token");
      const endpoint =
        type === "user"
          ? `${API_URL}/api/analytics/recommendations/users/${id}/click`
          : `${API_URL}/api/analytics/recommendations/content/${id}/click`;

      await sessionFetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch (error) {
      console.error("Error tracking click:", error);
    }
  }

  const getRecommendationIcon = (type: string) => {
    const icons: Record<string, string> = {
      follow: "👤",
      collaborate: "🤝",
      mentor: "🎓",
      thread: "💬",
      reply: "💭",
      topic: "📌",
    };
    return icons[type] || "✨";
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-bold mb-6">Recommended For You</h2>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-gray-200 rounded animate-pulse"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-xl font-bold mb-6">Recommended For You</h2>

      {/* Tabs */}
      <div className="flex gap-4 mb-6 border-b border-gray-200">
        <button
          onClick={() => setActiveTab("users")}
          className={`pb-3 px-2 font-semibold transition ${
            activeTab === "users"
              ? "text-blue-600 border-b-2 border-blue-600"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          Users ({userRecs.length})
        </button>
        <button
          onClick={() => setActiveTab("content")}
          className={`pb-3 px-2 font-semibold transition ${
            activeTab === "content"
              ? "text-blue-600 border-b-2 border-blue-600"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          Content ({contentRecs.length})
        </button>
      </div>

      {/* Users Recommendations */}
      {activeTab === "users" && (
        <div className="space-y-3">
          {userRecs.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No recommendations yet</p>
          ) : (
            userRecs.map((rec) => (
              <div
                key={rec.id}
                onClick={() => trackClick("user", rec.id)}
                className="p-4 border border-gray-200 rounded-lg hover:bg-blue-50 transition cursor-pointer group"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-2xl">{getRecommendationIcon(rec.recommendation_type)}</span>
                      <div>
                        <h4 className="font-semibold text-gray-900 group-hover:text-blue-600">
                          {rec.recommended_name}
                        </h4>
                        <p className="text-xs text-gray-500 capitalize">
                          {rec.recommendation_type} recommendation
                        </p>
                      </div>
                    </div>
                    <p className="text-sm text-gray-600">{rec.reason}</p>
                  </div>
                  <div className="ml-2 flex-shrink-0">
                    <div className="text-right">
                      <div className="text-xs font-semibold text-blue-600">
                        {(rec.score * 100).toFixed(0)}%
                      </div>
                      <div className="text-xs text-gray-500">Match</div>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Content Recommendations */}
      {activeTab === "content" && (
        <div className="space-y-3">
          {contentRecs.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No recommendations yet</p>
          ) : (
            contentRecs.map((rec) => (
              <div
                key={rec.id}
                onClick={() => trackClick("content", rec.id)}
                className="p-4 border border-gray-200 rounded-lg hover:bg-blue-50 transition cursor-pointer group"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-2xl">{getRecommendationIcon(rec.content_type)}</span>
                      <h4 className="font-semibold text-gray-900 group-hover:text-blue-600 capitalize">
                        {rec.content_type}
                      </h4>
                    </div>
                    <p className="text-sm text-gray-600">{rec.reason}</p>
                  </div>
                  <div className="ml-2 flex-shrink-0">
                    <div className="text-right">
                      <div className="text-xs font-semibold text-blue-600">
                        {(rec.recommendation_score * 100).toFixed(0)}%
                      </div>
                      <div className="text-xs text-gray-500">Relevant</div>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
