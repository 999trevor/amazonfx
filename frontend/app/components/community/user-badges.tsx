import React, { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";

interface Badge {
  badge_type: "helpfulness" | "participation" | "knowledge" | "community" | "moderator";
  badge_name: string;
  badge_description: string;
  earned_at: string;
}

interface UserBadgesProps {
  userId: number;
}

const BADGE_ICONS: Record<Badge["badge_type"], string> = {
  helpfulness: "🤝",
  participation: "💬",
  knowledge: "📚",
  community: "👥",
  moderator: "🛡️",
};

const BADGE_COLORS: Record<Badge["badge_type"], string> = {
  helpfulness: "bg-green-100 text-green-800",
  participation: "bg-blue-100 text-blue-800",
  knowledge: "bg-purple-100 text-purple-800",
  community: "bg-orange-100 text-orange-800",
  moderator: "bg-red-100 text-red-800",
};

export function UserBadges({ userId }: UserBadgesProps) {
  const [badges, setBadges] = useState<Badge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchBadges();
  }, [userId]);

  async function fetchBadges() {
    try {
      const res = await fetch(`${API_URL}/api/social/badges/${userId}`);
      const data = await res.json() as { badges?: Badge[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not load badges.");
      setBadges(data.badges || []);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load badges.");
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return <div className="flex gap-2">Loading...</div>;
  }

  if (error) return <div className="text-sm text-red-600" role="alert">{error}</div>;

  if (badges.length === 0) {
    return <div className="text-sm text-gray-500">No badges yet</div>;
  }

  return (
    <div className="space-y-3">
      <h4 className="font-semibold text-sm">Badges ({badges.length})</h4>
      <div className="flex flex-wrap gap-2">
        {badges.map((badge, idx) => (
          <div
            key={idx}
            className={`${BADGE_COLORS[badge.badge_type]} px-3 py-2 rounded-full flex items-center gap-2 cursor-help`}
            title={badge.badge_description}
          >
            <span className="text-lg">{BADGE_ICONS[badge.badge_type]}</span>
            <span className="text-xs font-semibold">{badge.badge_name}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-gray-500">
        Earned for contributions and community participation
      </p>
    </div>
  );
}
