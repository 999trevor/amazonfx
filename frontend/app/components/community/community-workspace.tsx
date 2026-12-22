import { useCallback, useEffect, useState } from "react";
import { CommunityFeed } from "./community-feed";
import { DirectMessages } from "./direct-messages";
import { NotificationCenter } from "./notification-center";
import { TradingRoomsPanel, type RoomCategory, type TrendingThread } from "./trading-rooms";
import { API_URL } from "../../lib/api";
import { authenticatedFetch } from "../../lib/auth-utils";
import { BrandMark } from "../ui/brand-mark";
import { Icon } from "../ui/icon";

type CommunitySection = "home" | "global" | "rooms" | "messages" | "find" | "notifications";

const navigation: Array<{ id: CommunitySection; label: string; icon: "grid" | "message" | "chart" | "search" | "bell" }> = [
  { id: "home", label: "Community Home", icon: "grid" },
  { id: "global", label: "Global Chat", icon: "message" },
  { id: "rooms", label: "Trading Rooms", icon: "chart" },
  { id: "messages", label: "Private Messages", icon: "message" },
  { id: "find", label: "Find Trader", icon: "search" },
  { id: "notifications", label: "Notifications", icon: "bell" },
];

const roomLinks: Array<{ id: RoomCategory; label: string }> = [
  { id: "general_discussion", label: "General Discussion" },
  { id: "market_analysis", label: "Market Analysis" },
  { id: "trading_strategies", label: "Trading Strategies" },
  { id: "news_and_events", label: "News & Events" },
  { id: "tools_and_resources", label: "Tools & Resources" },
];

export function CommunityWorkspace() {
  const [section, setSection] = useState<CommunitySection>("home");
  const [activeRoom, setActiveRoom] = useState<RoomCategory>("general_discussion");
  const [focusedThreadId, setFocusedThreadId] = useState<number | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [trending, setTrending] = useState<TrendingThread[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(true);
  const [trendingError, setTrendingError] = useState("");

  const loadTrending = useCallback(async () => {
    setTrendingError("");
    try {
      const response = await authenticatedFetch(`${API_URL}/api/forums/trending?limit=5`);
      if (!response.ok) throw new Error("Trending discussions could not be loaded.");
      const data = await response.json() as { threads?: TrendingThread[] };
      setTrending(data.threads ?? []);
    } catch (error) {
      setTrendingError(error instanceof Error ? error.message : "Trending discussions could not be loaded.");
    } finally {
      setTrendingLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTrending();
  }, [loadTrending]);

  const openRoom = (category: RoomCategory, threadId: number | null = null) => {
    setActiveRoom(category);
    setFocusedThreadId(threadId);
    setSection("rooms");
  };

  const activeSection = navigation.find(({ id }) => id === section);
  const isMessaging = section === "messages" || section === "find";

  return (
    <section className={`community-shell${isMessaging ? " is-messaging" : ""}`}>
      <aside className="community-rail" aria-label="Community navigation">
        <div className="community-brand">
          <BrandMark />
          <span>COMMUNITY</span>
        </div>
        <nav className="community-primary-nav" aria-label="Community sections">
          {navigation.map(({ id, label, icon }) => (
            <button
              type="button"
              key={id}
              className={`community-nav-item${section === id ? " active" : ""}`}
              onClick={() => {
                setSection(id);
                if (id !== "find") setSelectedMemberId(null);
                if (id === "rooms") setFocusedThreadId(null);
              }}
              aria-current={section === id ? "page" : undefined}
            >
              <Icon name={icon} size={17} />
              <span>{label}</span>
              {id === "messages" && unreadMessages > 0 && (
                <span className="community-nav-count">{unreadMessages > 99 ? "99+" : unreadMessages}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="community-room-nav">
          <div className="community-section-label">DISCUSSION ROOMS</div>
          {roomLinks.map(({ id, label }) => (
            <button
              type="button"
              key={id}
              className={`community-room-link${section === "rooms" && activeRoom === id ? " active" : ""}`}
              onClick={() => openRoom(id)}
              title={`${label} · threaded discussions, not live chat`}
            >
              <span className="room-link-dot" />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="community-rail-foot">
          <span className="community-secure-dot" />
          <span>Member-only space</span>
        </div>
      </aside>

      <main className="community-main">
        <header className="community-main-header">
          <div>
            <span className="community-kicker">AMAZONFX COMMUNITY</span>
            <h1>{section === "find" ? "Find a trader" : activeSection?.label ?? "Community"}</h1>
          </div>
          <div className="community-header-status">
            <span className="community-status-dot" />
            FX ID privacy
          </div>
        </header>
        <div className="community-main-content">
          {section === "home" && <CommunityFeed />}
          {section === "global" && (
            <section className="community-placeholder">
              <span className="community-placeholder-icon"><Icon name="message" size={23} /></span>
              <h2>Global chat isn’t available yet</h2>
              <p>There is no global real-time chat service connected. This space will stay empty until one is implemented.</p>
            </section>
          )}
          {section === "rooms" && (
            <TradingRoomsPanel
              category={activeRoom}
              focusedThreadId={focusedThreadId}
              onCategoryChange={(category) => {
                setActiveRoom(category);
                setFocusedThreadId(null);
              }}
              onFocusedThreadChange={setFocusedThreadId}
            />
          )}
          {isMessaging && (
            <DirectMessages
              focusLookup={section === "find"}
              onSelectedMemberChange={setSelectedMemberId}
              onUnreadCountChange={setUnreadMessages}
            />
          )}
          {section === "notifications" && <NotificationCenter />}
        </div>
      </main>

      <aside className="community-insights" aria-label="Community activity">
        <section className="community-side-card">
          <div className="community-side-heading">
            <div>
              <span className="community-kicker">PRESENCE</span>
              <h2>Online traders</h2>
            </div>
            <span className="community-live-label">NOT LIVE</span>
          </div>
          <div className="community-empty-side">
            <span className="community-presence-icon"><Icon name="users" size={18} /></span>
            <p>Live presence isn’t available yet.</p>
            <small>No online status is being simulated.</small>
          </div>
        </section>

        {selectedMemberId && isMessaging && (
          <section className="community-side-card">
            <span className="community-kicker">PRIVATE CHAT</span>
            <h2>Selected trader</h2>
            <div className="community-member-id">
              <span className="community-generated-avatar">{selectedMemberId.slice(-2)}</span>
              <strong>{selectedMemberId}</strong>
            </div>
            <p className="community-side-note">Only the public FX ID is shown here.</p>
          </section>
        )}

        <section className="community-side-card community-trending">
          <div className="community-side-heading">
            <div>
              <span className="community-kicker">FROM THE FORUMS</span>
              <h2>Trending discussions</h2>
            </div>
            <button type="button" className="community-refresh" onClick={() => void loadTrending()} aria-label="Refresh trending discussions">
              <Icon name="refresh" size={15} />
            </button>
          </div>
          {trendingLoading ? (
            <p className="community-side-state">Loading discussions…</p>
          ) : trendingError ? (
            <p className="community-side-error" role="alert">{trendingError}</p>
          ) : trending.length ? (
            <div className="community-trending-list">
              {trending.map((thread) => (
                <button
                  type="button"
                  key={thread.id}
                  onClick={() => openRoom(thread.category, thread.id)}
                  className="community-trending-item"
                >
                  <span>{thread.title}</span>
                  <small>{thread.reply_count} replies · {roomLinks.find(({ id }) => id === thread.category)?.label ?? "Discussion"}</small>
                </button>
              ))}
            </div>
          ) : (
            <p className="community-side-state">No trending discussions right now.</p>
          )}
        </section>

        <section className="community-side-card community-live-card">
          <span className="community-kicker">CHAT STATUS</span>
          <h2>Messages refresh while open</h2>
          <p>Private messages use the existing service and refresh periodically. They are not real-time yet.</p>
        </section>
      </aside>
    </section>
  );
}
