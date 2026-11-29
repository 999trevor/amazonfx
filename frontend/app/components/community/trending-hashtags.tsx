import React, { useState, useEffect } from "react";
import { Link } from "react-router";
import { API_URL } from "../../lib/api";

interface Hashtag {
  hashtag: string;
  usage_count: number;
  usage_24h: number;
}

export function TrendingHashtags() {
  const [hashtags, setHashtags] = useState<Hashtag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchTrendingHashtags();
    const interval = setInterval(fetchTrendingHashtags, 30000); // Refresh every 30s
    return () => clearInterval(interval);
  }, []);

  async function fetchTrendingHashtags() {
    try {
      const res = await fetch(`${API_URL}/api/social/hashtags/trending?limit=10`);
      const data = await res.json() as { trending_hashtags?: Hashtag[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not load trending topics.");
      setHashtags(data.trending_hashtags || []);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load trending topics.");
    } finally {
      setLoading(false);
    }
  }

  if (error) {
    return <div className="bg-white rounded-lg shadow p-6" role="alert">{error}</div>;
  }

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="font-bold text-lg mb-4">Trending</h3>
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-10 bg-gray-200 rounded animate-pulse"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow p-6 sticky top-20">
      <h3 className="font-bold text-lg mb-4">Trending</h3>
      <div className="space-y-4">
        {hashtags.length === 0 ? (
          <p className="text-gray-500 text-sm">No trending hashtags yet</p>
        ) : (
          hashtags.map((hashtag) => (
            <Link
              key={hashtag.hashtag}
              to={`/community/hashtags/${hashtag.hashtag}`}
              className="block hover:bg-gray-50 p-3 rounded transition"
            >
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="font-semibold text-blue-600">#{hashtag.hashtag}</h4>
                  <p className="text-xs text-gray-500">
                    {hashtag.usage_count} posts • {hashtag.usage_24h} today
                  </p>
                </div>
                <div className="text-right">
                  <div className="inline-block bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs font-semibold">
                    +{hashtag.usage_24h}
                  </div>
                </div>
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
