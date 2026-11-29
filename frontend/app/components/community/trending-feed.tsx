import React, { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";

interface TrendingThread {
  id: number;
  title: string;
  description: string;
  reply_count: number;
  helpful_votes: number;
  mention_count: number;
  subscription_count: number;
  views: number;
  engagement_score: number;
}

interface TrendingTopic {
  category: string;
  thread_count: number;
  total_views: number;
  total_replies: number;
  avg_views: number;
  topic_score: number;
}

export function TrendingFeed() {
  const [threads, setThreads] = useState<TrendingThread[]>([]);
  const [topics, setTopics] = useState<TrendingTopic[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"threads" | "topics">("threads");

  useEffect(() => {
    fetchTrendingData();
    const interval = setInterval(fetchTrendingData, 60000); // Refresh every minute
    return () => clearInterval(interval);
  }, []);

  async function fetchTrendingData() {
    try {
      const [threadsRes, topicsRes] = await Promise.all([
        fetch(`${API_URL}/api/analytics/trending/threads?limit=10`),
        fetch(`${API_URL}/api/analytics/trending/topics?limit=10`),
      ]);

      const threadsData = await threadsRes.json();
      const topicsData = await topicsRes.json();

      setThreads(threadsData.trending_threads || []);
      setTopics(topicsData.trending_topics || []);
      setLoading(false);
    } catch (error) {
      console.error("Error fetching trending data:", error);
    }
  }

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow">
        <div className="p-6">
          <h2 className="text-2xl font-bold mb-6">Trending Now</h2>
          <div className="space-y-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-32 bg-gray-200 rounded animate-pulse"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow">
      <div className="p-6">
        <h2 className="text-2xl font-bold mb-6">Trending Now</h2>

        {/* Tabs */}
        <div className="flex gap-4 mb-6 border-b border-gray-200">
          <button
            onClick={() => setActiveTab("threads")}
            className={`pb-3 px-2 font-semibold transition ${
              activeTab === "threads"
                ? "text-blue-600 border-b-2 border-blue-600"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Threads ({threads.length})
          </button>
          <button
            onClick={() => setActiveTab("topics")}
            className={`pb-3 px-2 font-semibold transition ${
              activeTab === "topics"
                ? "text-blue-600 border-b-2 border-blue-600"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Topics ({topics.length})
          </button>
        </div>

        {/* Threads Tab */}
        {activeTab === "threads" && (
          <div className="space-y-4">
            {threads.length === 0 ? (
              <p className="text-gray-500 text-center py-8">No trending threads yet</p>
            ) : (
              threads.map((thread, idx) => (
                <div
                  key={thread.id}
                  className="p-4 border border-gray-200 rounded-lg hover:bg-blue-50 transition"
                >
                  <div className="flex items-start gap-3">
                    {/* Rank Badge */}
                    <div className="flex-shrink-0 w-8 h-8 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center font-bold text-sm">
                      {idx + 1}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-lg text-gray-900 line-clamp-2 hover:text-blue-600">
                        {thread.title}
                      </h3>
                      <p className="text-sm text-gray-600 line-clamp-2 mt-1">
                        {thread.description}
                      </p>

                      {/* Stats */}
                      <div className="flex gap-4 mt-3 text-xs text-gray-500 flex-wrap">
                        <span className="flex items-center gap-1">
                          💬 {thread.reply_count} replies
                        </span>
                        <span className="flex items-center gap-1">
                          👍 {thread.helpful_votes} helpful
                        </span>
                        <span className="flex items-center gap-1">
                          👀 {thread.views} views
                        </span>
                        <span className="flex items-center gap-1">
                          🔥 {thread.engagement_score.toFixed(1)} engagement
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Topics Tab */}
        {activeTab === "topics" && (
          <div className="space-y-4">
            {topics.length === 0 ? (
              <p className="text-gray-500 text-center py-8">No trending topics yet</p>
            ) : (
              topics.map((topic, idx) => (
                <div
                  key={topic.category}
                  className="p-4 border border-gray-200 rounded-lg hover:bg-blue-50 transition"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl font-bold text-blue-600">#{idx + 1}</span>
                        <div>
                          <h3 className="font-semibold text-lg text-gray-900">
                            {topic.category}
                          </h3>
                          <p className="text-sm text-gray-600 mt-1">
                            {topic.thread_count} threads • {topic.total_replies} replies •{" "}
                            {topic.total_views} views
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="inline-block bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm font-semibold">
                        +{(topic.avg_views * topic.thread_count).toFixed(0)} activity
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
