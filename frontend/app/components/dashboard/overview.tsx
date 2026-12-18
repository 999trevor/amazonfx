import { useCallback, useEffect, useState } from "react";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";
import { Icon } from "../ui/icon";
import { MarketPanel } from "./market-panel";
import { TrendingFeed } from "../community/trending-feed";
import { AnalyticsDashboard } from "../community/analytics-dashboard";
import { Recommendations } from "../community/recommendations";
import { TrendingHashtags } from "../community/trending-hashtags";
import { ForumComplete } from "../community/forum-complete";
import { DirectMessages } from "../community/direct-messages";

interface EnrolledCourse {
  id: number;
  title: string;
  description: string;
  completed_at: string | null;
  enrolled_at: string;
}

interface Trade {
  id: number;
  symbol: string;
  result: string;
  opened_at: string;
}

interface ScheduledClass {
  id: number;
  title: string;
  starts_at: string;
  instructor_name?: string;
}

type OverviewTab = "learning" | "community" | "analytics";
type CommunityTab = "trending" | "forums" | "messages";

interface DashboardWidgets {
  accountCards: boolean;
  metrics: boolean;
  quickActions: boolean;
  activity: boolean;
  courses: boolean;
  progressChart: boolean;
  updates: boolean;
  upgrade: boolean;
}

export function Overview({ onSelect, currentUserId, widgets }: { onSelect: (label: string) => void; currentUserId: number; widgets: DashboardWidgets }) {
  const [activeTab, setActiveTab] = useState<OverviewTab>("learning");
  const [communitySubTab, setCommunitySubTab] = useState<CommunityTab>("trending");
  const [courses, setCourses] = useState<EnrolledCourse[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [upcomingClasses, setUpcomingClasses] = useState<ScheduledClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    setError("");
    try {
      const [coursesResponse, tradesResponse, classesResponse] = await Promise.all([
        fetch(`${API_URL}/api/courses/enrolled`, { credentials: "include", headers: getAuthHeaders() }),
        fetch(`${API_URL}/api/journal`, { credentials: "include", headers: getAuthHeaders() }),
        fetch(`${API_URL}/api/classes`, { credentials: "include", headers: getAuthHeaders() }),
      ]);
      const failed: string[] = [];

      if (coursesResponse.ok) {
        const result = await coursesResponse.json() as { enrollments?: EnrolledCourse[] };
        setCourses(result.enrollments ?? []);
      } else {
        failed.push("courses");
      }

      if (tradesResponse.ok) {
        const result = await tradesResponse.json() as { trades?: Trade[] };
        setTrades(result.trades ?? []);
      } else {
        failed.push("journal");
      }

      if (classesResponse.ok) {
        const result = await classesResponse.json() as { classes?: ScheduledClass[] };
        setUpcomingClasses(result.classes ?? []);
      } else {
        failed.push("classes");
      }

      if (failed.length) setError(`Some dashboard data could not be loaded: ${failed.join(", ")}.`);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load your dashboard data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const completedCourses = courses.filter((course) => course.completed_at).length;
  const currentCourses = courses.filter((course) => !course.completed_at);
  const nextClass = upcomingClasses[0];

  return (
    <>
      <div className="overview-tabs" role="tablist" aria-label="Dashboard views">
        <button type="button" role="tab" aria-selected={activeTab === "learning"} onClick={() => setActiveTab("learning")}>Learning</button>
        <button type="button" role="tab" aria-selected={activeTab === "community"} onClick={() => setActiveTab("community")}>Community</button>
        <button type="button" role="tab" aria-selected={activeTab === "analytics"} onClick={() => setActiveTab("analytics")}>Analytics</button>
      </div>

      {error && (
        <div className="overview-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void loadOverview()} disabled={loading}>{loading ? "Refreshing…" : "Retry"}</button>
        </div>
      )}

      {activeTab === "learning" && (
        <>
          <section className="member-dashboard">
            <header className="member-dashboard-toolbar">
              <div className="member-dashboard-tabs" aria-label="Workspace sections">
                <button className="active" type="button"><Icon name="grid" size={15} />Learning</button>
                <button type="button" onClick={() => onSelect("Community")}><Icon name="users" size={15} />Community</button>
                <button type="button" onClick={() => onSelect("Markets")}><Icon name="chart" size={15} />Markets</button>
              </div>
              <div className="member-dashboard-tools">
                <button type="button" onClick={() => onSelect("Trading tools")}><Icon name="tool" size={14} />Tools</button>
              </div>
            </header>

            {widgets.accountCards && <div className="member-account-grid">
              <button className="member-account-card member-account-personal" type="button" onClick={() => onSelect("My Learning")}>
                <span className="member-card-label">My learning</span>
                <strong>{loading ? "—" : courses.length} enrolled</strong>
                <span className="member-card-status">Active</span>
              </button>
              <button className="member-account-card member-account-progress" type="button" onClick={() => onSelect("Trading journal")}>
                <span className="member-card-label">Practice log</span>
                <strong>{loading ? "—" : trades.length} entries</strong>
                <span className="member-card-status">Private</span>
              </button>
              <button className="member-account-card member-account-tools" type="button" onClick={() => onSelect("Trading tools")}>
                <span className="member-card-label">Tools</span>
                <strong>{loading ? "—" : 4} calculators</strong>
                <span className="member-card-status">Available</span>
              </button>
            </div>}

            {widgets.metrics && <div className="member-metric-grid">
              <article><span>Enrolled courses</span><strong>{loading ? "—" : courses.length}</strong></article>
              <article><span>Completed</span><strong>{loading ? "—" : completedCourses}</strong></article>
              <article><span>In progress</span><strong>{loading ? "—" : currentCourses.length}</strong></article>
              <article><span>Journal entries</span><strong>{loading ? "—" : trades.length}</strong></article>
            </div>}

            {widgets.quickActions && <div className="member-action-bar">
              <span>Quick action</span>
              <button type="button" onClick={() => onSelect(currentCourses.length ? "My Learning" : "Courses")}>{currentCourses.length ? "Continue learning" : "Browse courses"}</button>
              <button type="button" onClick={() => onSelect("Trading journal")}>Add journal entry</button>
              <button type="button" onClick={() => onSelect("Trading tools")}>Open tools</button>
              <button type="button" onClick={() => onSelect("Classes")}>View classes</button>
            </div>}

            <div className="member-dashboard-grid">
              <div className="member-dashboard-main">
                {widgets.activity && <section className="member-panel member-table-panel">
                  <div className="member-panel-heading">
                    <div><span>Recent activity</span><strong>{loading ? "Loading…" : "Learning and journal history"}</strong></div>
                    <button type="button" onClick={() => onSelect("Trading journal")}>View journal</button>
                  </div>
                  {loading ? <p className="member-empty">Loading your activity…</p> : trades.length ? (
                    <div className="member-table-wrap">
                      <table className="member-table">
                        <thead><tr><th>Activity</th><th>Status</th><th>Type</th><th>Date</th></tr></thead>
                        <tbody>
                          {trades.slice(0, 5).map((trade) => (
                            <tr key={trade.id}>
                              <td><span className="member-table-check" />{trade.symbol}</td>
                              <td><span className="member-status">{trade.result}</span></td>
                              <td>Journal entry</td>
                              <td>{new Date(trade.opened_at).toLocaleDateString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="member-empty">No journal activity yet. Add a private practice entry when ready.</p>}
                </section>}

                {widgets.courses && currentCourses.length > 0 && (
                  <section className="member-panel">
                    <div className="member-panel-heading">
                      <div><span>Your learning</span><strong>Continue where you left off</strong></div>
                      <button type="button" onClick={() => onSelect("My Learning")}>View learning</button>
                    </div>
                    <div className="member-course-list">
                      {currentCourses.slice(0, 3).map((course) => (
                        <button type="button" key={course.id} onClick={() => onSelect("My Learning")}>
                          <span className="member-course-icon"><Icon name="book" size={16} /></span>
                          <span><strong>{course.title}</strong><small>Enrolled {new Date(course.enrolled_at).toLocaleDateString()}</small></span>
                          <Icon name="chevron" size={15} />
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>

              <aside className="member-dashboard-rail">
                {widgets.progressChart && <section className="member-panel member-chart-panel">
                  <div className="member-panel-heading">
                    <div><span>Learning progress</span><strong>Activity overview</strong></div>
                    <button type="button" aria-label="More chart options">•••</button>
                  </div>
                  <div className="member-progress-chart" aria-label="Learning and journal progress chart">
                    <svg viewBox="0 0 260 150" role="img">
                      <g className="member-chart-grid"><line x1="28" y1="25" x2="250" y2="25" /><line x1="28" y1="58" x2="250" y2="58" /><line x1="28" y1="91" x2="250" y2="91" /><line x1="28" y1="124" x2="250" y2="124" /></g>
                      <path className="member-chart-line" d="M28 118 C58 102,70 112,94 82 S130 58,152 68 S194 42,250 30" />
                      <circle cx="250" cy="30" r="5" />
                    </svg>
                  </div>
                </section>}

                {widgets.updates && <section className="member-panel member-alert-panel">
                  <div className="member-panel-heading">
                    <div><span>Workspace</span><strong>Updates</strong></div>
                    <button type="button" aria-label="More update options">•••</button>
                  </div>
                  <button type="button" onClick={() => onSelect(nextClass ? "Classes" : "Courses")}>
                    <span className="member-alert-dot" />
                    <span><strong>{nextClass ? "Upcoming class" : "Learning reminder"}</strong><small>{nextClass ? nextClass.title : "Choose a course to continue"}</small></span>
                  </button>
                  <button type="button" onClick={() => onSelect("Trading journal")}>
                    <span className="member-alert-dot gold" />
                    <span><strong>Private journal</strong><small>{trades.length ? `${trades.length} entries recorded` : "Ready for your first entry"}</small></span>
                  </button>
                </section>}

                {widgets.upgrade && <button className="member-upgrade-card" type="button" onClick={() => onSelect("Courses")}>
                  <span><strong>Continue growing</strong><small>Explore your next learning path</small></span>
                  <Icon name="chevron" size={16} />
                </button>}
              </aside>
            </div>
          </section>
        </>
      )}

      {activeTab === "community" && (
        <section className="overview-community">
          <div className="overview-community-tabs" role="tablist" aria-label="Community sections">
            <button type="button" role="tab" aria-selected={communitySubTab === "trending"} onClick={() => setCommunitySubTab("trending")}>Trending & discover</button>
            <button type="button" role="tab" aria-selected={communitySubTab === "forums"} onClick={() => setCommunitySubTab("forums")}>Forums & threads</button>
            <button type="button" role="tab" aria-selected={communitySubTab === "messages"} onClick={() => setCommunitySubTab("messages")}>Direct messages</button>
          </div>
          {communitySubTab === "trending" && (
            <div className="community-discovery-grid">
              <TrendingFeed />
              <div><TrendingHashtags /><Recommendations /></div>
            </div>
          )}
          {communitySubTab === "forums" && <ForumComplete />}
          {communitySubTab === "messages" && <DirectMessages currentUserId={currentUserId} />}
        </section>
      )}

      {activeTab === "analytics" && <AnalyticsDashboard />}
    </>
  );
}
