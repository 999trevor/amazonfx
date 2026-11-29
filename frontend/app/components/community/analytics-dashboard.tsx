import React, { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";

interface CommunityMetrics {
  total_users: number;
  active_users_30d: number;
  total_threads: number;
  total_replies: number;
  avg_engagement_score: number;
  total_badges_earned: number;
  activity_rate: string;
}

interface TimelineEntry {
  activity_date: string;
  threads_posted: number;
  replies_posted: number;
  messages_sent: number;
  active_users: number;
  daily_engagement: number;
}

export function AnalyticsDashboard() {
  const [metrics, setMetrics] = useState<CommunityMetrics | null>(null);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchAnalytics();
  }, []);

  async function fetchAnalytics() {
    try {
      const [metricsRes, timelineRes] = await Promise.all([
        fetch(`${API_URL}/api/analytics/community/metrics`),
        fetch(`${API_URL}/api/analytics/timeline?days=30`),
      ]);

      const metricsData = await metricsRes.json() as CommunityMetrics & { error?: string };
      const timelineData = await timelineRes.json() as { timeline?: TimelineEntry[]; error?: string };
      if (!metricsRes.ok || !timelineRes.ok) {
        throw new Error(metricsData.error ?? timelineData.error ?? "Could not load community analytics.");
      }

      setMetrics(metricsData);
      setTimeline(timelineData.timeline || []);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load community analytics.");
    } finally {
      setLoading(false);
    }
  }

  if (error) return <p role="alert" className="text-red-600">{error}</p>;

  if (loading || !metrics) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="bg-white rounded-lg shadow p-6 h-32 animate-pulse bg-gray-200"></div>
        ))}
      </div>
    );
  }

  // Calculate max for chart scaling
  const maxDailyEngagement = Math.max(...timeline.map((t) => t.daily_engagement || 0), 1);

  return (
    <div className="space-y-6">
      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Total Users</div>
          <div className="text-3xl font-bold text-blue-600 mt-2">{metrics.total_users}</div>
          <div className="text-xs text-gray-500 mt-2">
            {metrics.active_users_30d} active (30d)
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Activity Rate</div>
          <div className="text-3xl font-bold text-green-600 mt-2">{metrics.activity_rate}</div>
          <div className="text-xs text-gray-500 mt-2">Last 30 days</div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Threads & Replies</div>
          <div className="text-3xl font-bold text-purple-600 mt-2">
            {metrics.total_threads}
          </div>
          <div className="text-xs text-gray-500 mt-2">{metrics.total_replies} replies</div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Avg Engagement</div>
          <div className="text-3xl font-bold text-orange-600 mt-2">
            {(metrics.avg_engagement_score || 0).toFixed(1)}
          </div>
          <div className="text-xs text-gray-500 mt-2">{metrics.total_badges_earned} badges</div>
        </div>
      </div>

      {/* Daily Engagement Chart */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold mb-6">Daily Engagement (30 days)</h3>

        {timeline.length === 0 ? (
          <p className="text-gray-500 text-center py-8">No activity data yet</p>
        ) : (
          <div className="flex items-end justify-between gap-1 h-48">
            {timeline.map((entry, idx) => (
              <div key={idx} className="flex-1 flex flex-col items-center justify-end group">
                <div
                  className="w-full bg-gradient-to-t from-blue-500 to-blue-400 rounded-t hover:from-blue-600 hover:to-blue-500 transition cursor-pointer"
                  style={{
                    height: `${Math.max(
                      (entry.daily_engagement / maxDailyEngagement) * 100,
                      5
                    )}%`,
                  }}
                  title={`${entry.activity_date}: ${entry.daily_engagement} engagement`}
                ></div>
                <div className="text-xs text-gray-500 mt-2 text-center group-hover:text-blue-600 transition">
                  {new Date(entry.activity_date).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-4 mt-6 pt-6 border-t border-gray-200">
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-900">
              {timeline.reduce((sum, t) => sum + t.threads_posted, 0)}
            </div>
            <div className="text-xs text-gray-600">Threads Posted</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-900">
              {timeline.reduce((sum, t) => sum + t.active_users, 0)}
            </div>
            <div className="text-xs text-gray-600">Active Users</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-900">
              {timeline.reduce((sum, t) => sum + t.messages_sent, 0)}
            </div>
            <div className="text-xs text-gray-600">Messages Sent</div>
          </div>
        </div>
      </div>
    </div>
  );
}
