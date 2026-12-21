import { useEffect, useState } from "react";
import type { Route } from "./+types/admin";
import { useNavigate } from "react-router";
import { API_URL } from "../lib/api";
import { getAuthHeaders, performLogout } from "../lib/auth-utils";
import { AuthGuard } from "../components/auth/auth-guard";
import { CommunityManagement } from "../components/admin/community-management";
import { AdvancedClassManagement } from "../components/admin/advanced-class-management";
import type { Account } from "../types";
import { BrandMark } from "../components/ui/brand-mark";
import { Icon } from "../components/ui/icon";
import { CoursesManagement } from "../components/admin/courses-management";
import { LessonManagement } from "../components/admin/lesson-management";
import { QuizAssignmentManagement } from "../components/admin/quiz-assignment-management";
import { EnrollmentManagement } from "../components/admin/enrollment-management";
import { ProgressTracking } from "../components/admin/progress-tracking";
import { SignalsWorkspace } from "../components/dashboard/signals-workspace";
import { BotsManagement } from "../components/admin/bots-management";
import { BotSalesDashboard } from "../components/admin/bot-sales-dashboard";
import { SupportInbox } from "../components/admin/support-inbox";
import { NotificationControls } from "../components/admin/notification-controls";
import { SocialLinksManagement } from "../components/admin/social-links-management";
import type { IconName } from "../types";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Admin Dashboard — AmazonFX" },
    { name: "description", content: "Platform management and administration." },
  ];
}

interface AdminStats {
  users: {
    total: number;
    active: number;
    newThisMonth: number;
  };
  courses: {
    total: number;
    published: number;
  };
  enrollments: {
    total: number;
    completed: number;
    recentWeek: number;
  };
  payments: {
    confirmed: number;
    revenueByCurrency: Array<{ currency: string; amount: number | string }>;
    pending: number;
    pendingByCurrency: Array<{ currency: string; amount: number | string }>;
    failed: number;
  };
  community: {
    posts: number;
    reported: number;
  };
}

interface Student {
  id: number;
  name: string;
  email: string;
  role: string;
  status: string;
  created_at: string;
  last_login: string | null;
  enrollment_count: number;
}

interface Course {
  id: number;
  title: string;
  level: string;
  price: number;
  currency: string;
  is_free: boolean;
  status: string;
  enrollment_count: number;
}

interface Activity {
  id: string;
  user_name: string;
  course_title: string;
  enrolled_at: string;
  payment_amount: number | string | null;
  payment_status: string;
}

type AdminTab =
  | "overview"
  | "users"
  | "courses"
  | "classes"
  | "lessons"
  | "quizzes"
  | "enrollments"
  | "progress"
  | "billing"
  | "community"
  | "signals"
  | "bots"
  | "bot-sales"
  | "support"
  | "notifications"
  | "social-links";

const adminNavigation: { id: AdminTab; label: string; icon: IconName }[] = [
  { id: "overview", label: "Dashboard", icon: "chart" },
  { id: "users", label: "Users", icon: "users" },
  { id: "courses", label: "Courses", icon: "book" },
  { id: "classes", label: "Classes", icon: "graduation" },
  { id: "lessons", label: "Lessons", icon: "journal" },
  { id: "quizzes", label: "Quizzes & assignments", icon: "check" },
  { id: "enrollments", label: "Enrollments", icon: "users" },
  { id: "progress", label: "Progress tracking", icon: "chart" },
  { id: "billing", label: "Billing", icon: "dollar" },
  { id: "community", label: "Community", icon: "message" },
  { id: "signals", label: "Trade signals", icon: "send" },
  { id: "bots", label: "Bots storefront", icon: "bot" },
  { id: "bot-sales", label: "Bot sales", icon: "dollar" },
  { id: "support", label: "Support inbox", icon: "message" },
  { id: "notifications", label: "Notifications", icon: "bell" },
  { id: "social-links", label: "Social links", icon: "share" },
];

function formatPaymentTotals(totals: Array<{ currency: string; amount: number | string }> = []) {
  if (!totals.length) return "—";
  return totals.map(({ currency, amount }) => new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
  }).format(Number(amount))).join(" · ");
}

function failedRequestLabel(label: string, response: Response) {
  return `${label} (HTTP ${response.status})`;
}

export default function AdminDashboard() {
  const [account, setAccount] = useState<Account | null>(null);

  return (
    <AuthGuard requireAdmin={true} onAuthenticated={setAccount}>
      <AdminDashboardContent account={account} />
    </AuthGuard>
  );
}

function AdminDashboardContent({ account }: { account: Account | null }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [studentPage, setStudentPage] = useState(1);
  const [studentPages, setStudentPages] = useState(1);
  const [loadingMoreStudents, setLoadingMoreStudents] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<Student | null>(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [actionMessage, setActionMessage] = useState("");
  const [dataError, setDataError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void loadData().finally(() => setLoading(false));
  }, []);

  async function loadData() {
    setRefreshing(true);
    const failedRequests: string[] = [];
    try {
      const statsRes = await fetch(`${API_URL}/api/admin-dashboard/overview`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (statsRes.ok) {
        const data = await statsRes.json() as AdminStats;
        setStats(data);
      } else failedRequests.push(failedRequestLabel("overview metrics", statsRes));

      const studentsRes = await fetch(`${API_URL}/api/admin-students?page=1&limit=100`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (studentsRes.ok) {
        const data = await studentsRes.json() as {
          students?: Array<Omit<Student, "last_login" | "enrollment_count"> & {
            last_login_at?: string | null;
            enrolled_courses?: number;
          }>;
          pagination?: { page?: number; pages?: number };
        };
        setStudents((data.students || []).map((student) => ({
          ...student,
          last_login: student.last_login_at ?? null,
          enrollment_count: Number(student.enrolled_courses ?? 0),
        })));
        setStudentPage(data.pagination?.page ?? 1);
        setStudentPages(data.pagination?.pages ?? 1);
      } else failedRequests.push(failedRequestLabel("users", studentsRes));

      const coursesRes = await fetch(`${API_URL}/api/admin/courses`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (coursesRes.ok) {
        const data = await coursesRes.json() as {
          courses?: Array<Omit<Course, "enrollment_count" | "price"> & {
            enrollments?: number;
            price?: number | string;
          }>;
        };
        const availableCourses: Course[] = (data.courses || []).map((course) => ({
          ...course,
          price: Number(course.price ?? 0),
          enrollment_count: Number(course.enrollments ?? 0),
        }));
        setCourses(availableCourses);
      } else failedRequests.push(failedRequestLabel("courses", coursesRes));

      const activityRes = await fetch(`${API_URL}/api/admin-dashboard/recent-activity`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (activityRes.ok) {
        const data = await activityRes.json() as { enrollments?: Activity[] };
        setActivities(data.enrollments || []);
      } else failedRequests.push(failedRequestLabel("recent activity", activityRes));

      setDataError(failedRequests.length
        ? `Some admin data could not be loaded: ${failedRequests.join(", ")}. Refresh to try again.`
        : "");
    } catch (error) {
      console.error("Failed to load admin data:", error);
      setDataError("Admin data could not be loaded. Check the API connection and try again.");
    } finally {
      setRefreshing(false);
    }
  }

  async function loadMoreStudents() {
    if (loadingMoreStudents || studentPage >= studentPages) return;
    setLoadingMoreStudents(true);
    try {
      const nextPage = studentPage + 1;
      const response = await fetch(`${API_URL}/api/admin-students?page=${nextPage}&limit=100`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const data = await response.json() as {
        students?: Array<Omit<Student, "last_login" | "enrollment_count"> & {
          last_login_at?: string | null;
          enrolled_courses?: number;
        }>;
        pagination?: { page?: number; pages?: number };
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "Could not load more users.");
      const nextStudents = (data.students ?? []).map((student) => ({
        ...student,
        last_login: student.last_login_at ?? null,
        enrollment_count: Number(student.enrolled_courses ?? 0),
      }));
      setStudents((current) => {
        const existingIds = new Set(current.map((student) => student.id));
        return [...current, ...nextStudents.filter((student) => !existingIds.has(student.id))];
      });
      setStudentPage(data.pagination?.page ?? nextPage);
      setStudentPages(data.pagination?.pages ?? studentPages);
      setDataError("");
    } catch (error) {
      setDataError(error instanceof Error ? error.message : "Could not load more users.");
    } finally {
      setLoadingMoreStudents(false);
    }
  }

  function selectTab(tab: AdminTab) {
    setActiveTab(tab);
    setSearchQuery("");
  }

  async function updateUserRole(userId: number, newRole: string) {
    try {
      const response = await fetch(`${API_URL}/api/admin-students/${userId}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({ role: newRole }),
      });
      if (response.ok) {
        await loadData();
        showMessage(`✅ Role updated to ${newRole}`);
      } else {
        showMessage("❌ Failed to update role");
      }
    } catch (error) {
      showMessage("❌ Error updating role");
    }
  }

  async function updateUserStatus(userId: number, newStatus: string) {
    try {
      const response = await fetch(`${API_URL}/api/admin-students/${userId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({ status: newStatus }),
      });
      if (response.ok) {
        await loadData();
        showMessage(`✅ Status updated to ${newStatus}`);
      } else {
        showMessage("❌ Failed to update status");
      }
    } catch (error) {
      showMessage("❌ Error updating status");
    }
  }

  async function viewUserDetails(userId: number) {
    try {
      const response = await fetch(`${API_URL}/api/admin-students/${userId}`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const data = await response.json() as {
        user?: Omit<Student, "last_login" | "enrollment_count"> & { last_login_at?: string | null };
        enrollments?: unknown[];
        error?: string;
      };
      if (!response.ok || !data.user) throw new Error(data.error ?? "Could not load user details.");
      setSelectedUser({
        ...data.user,
        last_login: data.user.last_login_at ?? null,
        enrollment_count: data.enrollments?.length ?? 0,
      });
      setShowUserModal(true);
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Failed to load user details.");
    }
  }

  async function deleteUser(userId: number, userName: string) {
    if (!confirm(`⚠️ Are you sure you want to delete ${userName}? This action cannot be undone.`)) {
      return;
    }
    
    try {
      const response = await fetch(`${API_URL}/api/admin/users/${userId}`, {
        method: "DELETE",
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (response.ok) {
        await loadData();
        setShowUserModal(false);
        showMessage(`✅ User ${userName} deleted`);
      } else {
        showMessage("❌ Failed to delete user");
      }
    } catch (error) {
      showMessage("❌ Error deleting user");
    }
  }

  function showMessage(message: string) {
    setActionMessage(message);
    setTimeout(() => setActionMessage(""), 3000);
  }

  const filteredStudents = students.filter(u => 
    u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedCourse = courses.find((course) => course.id === selectedCourseId) ?? null;

  if (loading) {
    return (
      <div className="app-shell admin-shell">
        <main className="dashboard-gate">
          <a href="/" className="landing-brand"><BrandMark /></a>
          <span className="eyebrow dark-eyebrow">ADMIN PORTAL</span>
          <h1>Loading admin dashboard…</h1>
          <p>Please wait while we verify your permissions.</p>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell admin-shell">
      {/* Action Message Toast */}
      {actionMessage && (
        <div style={{
          position: "fixed",
          top: "20px",
          right: "20px",
          background: actionMessage.includes("✅") ? "#edf5ef" : "#fff1f0",
          color: actionMessage.includes("✅") ? "#4f8261" : "#a45f51",
          padding: "12px 20px",
          borderRadius: "8px",
          boxShadow: "0 4px 16px rgba(0,0,0,0.1)",
          zIndex: 1000,
          fontSize: "12px",
          fontWeight: "600",
          border: `1px solid ${actionMessage.includes("✅") ? "#c6d9ca" : "#f2d7d0"}`,
        }}>
          {actionMessage}
        </div>
      )}

      {/* Sidebar */}
      <aside className="sidebar admin-sidebar">
        <a href="/" className="brand-link">
          <div className="brand-lockup">
            <BrandMark />
            <h2 className="brand-name">Amazon<span>FX</span></h2>
          </div>
        </a>

        <div className="workspace-label">ADMIN CONTROL</div>
        
        <nav className="side-nav admin-nav" aria-label="Admin dashboard sections">
          {adminNavigation.map(({ id, label, icon }) => {
            const count = id === "users"
              ? students.length
              : id === "courses"
                ? courses.length
                : id === "billing"
                  ? stats?.payments.pending
                  : id === "community"
                    ? stats?.community.reported
                    : undefined;

            return (
              <button
                key={id}
                type="button"
                className={`nav-item ${activeTab === id ? "active" : ""}`}
                onClick={() => selectTab(id)}
                aria-current={activeTab === id ? "page" : undefined}
                title={label}
              >
                <Icon name={icon} size={17} />
                <span className="admin-nav-label">{label}</span>
                {count ? <span className="nav-tag">{count}</span> : null}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <div className="upgrade-icon">
              <Icon name="shield" size={15} />
            </div>
            <h3 className="upgrade-title">Admin Access Only</h3>
            <p className="upgrade-copy">Restricted area. Platform administrator controls and monitoring.</p>
          </div>

          <div className="sidebar-user">
            <div className="avatar">
              {account?.name ? account.name[0].toUpperCase() : "A"}
            </div>
            <div className="sidebar-user-copy">
              <strong>{account?.name || "Admin"}</strong>
              <span>Administrator</span>
            </div>
            <button
              type="button"
              className="user-menu"
              onClick={() => setAccountMenuOpen(!accountMenuOpen)}
              title="Account menu"
              aria-label="Open account menu"
              aria-expanded={accountMenuOpen}
            >
              <Icon name="dots" size={14} />
            </button>
          </div>

          {accountMenuOpen && (
            <div className="admin-account-menu">
              <button
                onClick={() => {
                  performLogout(() => navigate("/admin-login", { replace: true }));
                }}
                type="button"
              >
                <Icon name="logout" size={15} />
                Sign out
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-area admin-main">
        {/* Topbar */}
        <header className="topbar">
          <div className="breadcrumb">
            <span>Admin</span>
            <Icon name="chevron" size={10} />
            <strong>{adminNavigation.find(({ id }) => id === activeTab)?.label}</strong>
          </div>
          <div className="topbar-actions admin-topbar-actions">
            {activeTab === "users" && (
              <input
                className="admin-search"
                type="search"
                aria-label="Search users"
                placeholder="Search users…"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            )}
            <button
              className="topbar-icon"
              type="button"
              onClick={() => void loadData()}
              disabled={refreshing}
              title="Refresh dashboard data"
              aria-label="Refresh dashboard data"
            >
              <Icon name="refresh" size={16} />
            </button>
            <button
              className="admin-signout"
              type="button"
              onClick={() => performLogout(() => navigate("/admin-login", { replace: true }))}
            >
              <Icon name="logout" size={15} />
              <span>Sign out</span>
            </button>
          </div>
        </header>

        {/* Content */}
        <div className="page-content admin-content">
          {dataError && (
            <div className="admin-data-error" role="alert">
              <span>{dataError}</span>
              <button type="button" onClick={() => void loadData()} disabled={refreshing}>
                {refreshing ? "Refreshing…" : "Retry"}
              </button>
            </div>
          )}
          {["lessons", "quizzes", "enrollments", "progress"].includes(activeTab) && (
            <section className="admin-course-context" aria-label="Course filter">
              <div>
                <span className="admin-context-kicker">COURSE CONTEXT</span>
                <strong>{selectedCourse?.title ?? (activeTab === "lessons" || activeTab === "quizzes" ? "Choose a course to continue" : "All courses")}</strong>
              </div>
              {courses.length > 0 ? (
                <label>
                  <span className="sr-only">Select course</span>
                  <select
                    value={selectedCourseId ?? ""}
                    onChange={(event) => setSelectedCourseId(event.target.value ? Number(event.target.value) : null)}
                  >
                    {activeTab === "enrollments" || activeTab === "progress"
                      ? <option value="">All courses</option>
                      : <option value="">Select a course</option>}
                    {courses.map((course) => (
                      <option key={course.id} value={course.id}>{course.title}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <button className="sign-in-button" type="button" onClick={() => selectTab("courses")}>
                  Create a course
                </button>
              )}
            </section>
          )}
          {activeTab === "overview" && (
            <>
              {/* Welcome Banner */}
              <div className="welcome-banner" style={{ marginBottom: "32px" }}>
                <div className="welcome-content">
                  <span className="eyebrow">ADMIN DASHBOARD</span>
                  <h1>Platform Overview</h1>
                  <p>Monitor platform activity, manage users, and track performance metrics in real-time.</p>
                  <button className="primary-button" onClick={() => setActiveTab("users")}>
                    Manage Users
                    <Icon name="arrow" size={14} />
                  </button>
                </div>
                <div className="banner-art">
                  <span className="art-sun"></span>
                  <span className="art-orbit"></span>
                  <span className="art-orbit orbit-two"></span>
                  <div className="art-chart">
                    <span></span><span></span><span></span><span></span><span></span><span></span><span></span>
                  </div>
                  <div className="art-caption">
                    <Icon name="chart" size={11} />
                    LIVE METRICS
                  </div>
                </div>
              </div>

              {/* Stats Grid */}
              <div style={{ 
                display: "grid", 
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", 
                gap: "20px",
                marginBottom: "32px"
              }}>
                {[
                  { 
                    label: "Total Users", 
                    value: stats?.users.total || 0,
                    subValue: `${stats?.users.active || 0} active`,
                    change: `+${stats?.users.newThisMonth || 0} this month`,
                    icon: "users",
                    color: "#6bb998"
                  },
                  { 
                    label: "Total Courses", 
                    value: stats?.courses.total || 0,
                    subValue: `${stats?.courses.published || 0} published`,
                    change: "Live content",
                    icon: "book",
                    color: "#7da1ba"
                  },
                  { 
                    label: "Enrollments", 
                    value: stats?.enrollments.total || 0,
                    subValue: `${stats?.enrollments.completed || 0} completed`,
                    change: `+${stats?.enrollments.recentWeek || 0} this week`,
                    icon: "check",
                    color: "#8db46f"
                  },
                  { 
                    label: "Revenue", 
                    value: formatPaymentTotals(stats?.payments.revenueByCurrency),
                    subValue: `${stats?.payments.confirmed || 0} payments`,
                    change: stats?.payments.pending ? `${stats.payments.pending} pending` : "All clear",
                    icon: "dollar",
                    color: "#b8a768"
                  },
                ].map((stat, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: "#fff",
                      border: "1px solid #eaeeea",
                      borderRadius: "12px",
                      padding: "24px",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
                      transition: "all 0.2s",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = "translateY(-2px)";
                      e.currentTarget.style.boxShadow = "0 4px 16px rgba(0,0,0,0.06)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = "translateY(0)";
                      e.currentTarget.style.boxShadow = "0 2px 8px rgba(0,0,0,0.02)";
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
                      <div style={{
                        width: "42px",
                        height: "42px",
                        borderRadius: "9px",
                        background: `${stat.color}15`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: stat.color,
                      }}>
                        <Icon name={stat.icon as IconName} size={20} />
                      </div>
                      <span style={{
                        fontSize: "9px",
                        fontWeight: "700",
                        letterSpacing: "0.5px",
                        color: "#86a396",
                        background: "#f7f8f6",
                        padding: "4px 9px",
                        borderRadius: "4px",
                      }}>
                        {stat.change}
                      </span>
                    </div>
                    <div style={{ fontSize: "12px", color: "#8b968f", marginBottom: "6px" }}>
                      {stat.label}
                    </div>
                    <div style={{ fontSize: "32px", fontWeight: "600", color: "#1d2a25", letterSpacing: "-1px", marginBottom: "4px" }}>
                      {stat.value}
                    </div>
                    <div style={{ fontSize: "11px", color: "#9aad9f" }}>
                      {stat.subValue}
                    </div>
                  </div>
                ))}
              </div>

              {/* Recent Activity */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
                <div style={{
                  background: "#fff",
                  border: "1px solid #eaeeea",
                  borderRadius: "12px",
                  padding: "24px",
                }}>
                  <h3 style={{ margin: "0 0 20px 0", fontSize: "14px", fontWeight: "600", color: "#1d2a25" }}>
                    Recent Enrollments
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {activities.slice(0, 5).map((activity) => (
                      <div key={activity.id} style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "12px",
                        background: "#f7f8f6",
                        borderRadius: "8px",
                      }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                          <div className="avatar avatar-small">
                            {activity.user_name[0].toUpperCase()}
                          </div>
                          <div>
                            <div style={{ fontSize: "11px", fontWeight: "600", color: "#33423a" }}>
                              {activity.user_name}
                            </div>
                            <div style={{ fontSize: "10px", color: "#8b968f" }}>
                              {activity.course_title}
                            </div>
                          </div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontSize: "11px", fontWeight: "600", color: Number(activity.payment_amount ?? 0) === 0 ? "#6bb998" : "#b8a768" }}>
                            {Number(activity.payment_amount ?? 0) === 0 ? "FREE" : `$${Number(activity.payment_amount).toLocaleString()}`}
                          </div>
                          <div style={{ fontSize: "9px", color: "#9aad9f" }}>
                            {new Date(activity.enrolled_at).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{
                  background: "#fff",
                  border: "1px solid #eaeeea",
                  borderRadius: "12px",
                  padding: "24px",
                }}>
                  <h3 style={{ margin: "0 0 20px 0", fontSize: "14px", fontWeight: "600", color: "#1d2a25" }}>
                    Popular Courses
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {courses.slice(0, 5).map((course) => (
                      <div key={course.id} style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "12px",
                        background: "#f7f8f6",
                        borderRadius: "8px",
                      }}>
                        <div>
                          <div style={{ fontSize: "11px", fontWeight: "600", color: "#33423a", marginBottom: "4px" }}>
                            {course.title}
                          </div>
                          <div style={{ fontSize: "10px", color: "#8b968f" }}>
                            {course.enrollment_count || 0} students
                          </div>
                        </div>
                        <div style={{ fontSize: "11px", fontWeight: "600", color: course.is_free ? "#6bb998" : "#b8a768" }}>
                          {course.is_free ? "FREE" : new Intl.NumberFormat(undefined, {
                            style: "currency",
                            currency: course.currency || "USD",
                          }).format(course.price)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === "users" && (
            <div style={{
              background: "#fff",
              border: "1px solid #eaeeea",
              borderRadius: "12px",
              padding: "24px",
            }}>
              <h2 style={{ margin: "0 0 24px 0", fontSize: "16px", fontWeight: "600", color: "#1d2a25" }}>
                User Management
              </h2>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #eaeeea" }}>
                      <th style={{ padding: "12px", textAlign: "left", fontSize: "10px", fontWeight: "700", color: "#8b968f", letterSpacing: "0.5px" }}>USER</th>
                      <th style={{ padding: "12px", textAlign: "left", fontSize: "10px", fontWeight: "700", color: "#8b968f", letterSpacing: "0.5px" }}>EMAIL</th>
                      <th style={{ padding: "12px", textAlign: "left", fontSize: "10px", fontWeight: "700", color: "#8b968f", letterSpacing: "0.5px" }}>ROLE</th>
                      <th style={{ padding: "12px", textAlign: "left", fontSize: "10px", fontWeight: "700", color: "#8b968f", letterSpacing: "0.5px" }}>STATUS</th>
                      <th style={{ padding: "12px", textAlign: "left", fontSize: "10px", fontWeight: "700", color: "#8b968f", letterSpacing: "0.5px" }}>JOINED</th>
                      <th style={{ padding: "12px", textAlign: "left", fontSize: "10px", fontWeight: "700", color: "#8b968f", letterSpacing: "0.5px" }}>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStudents.map((student) => (
                      <tr key={student.id} style={{ borderBottom: "1px solid #f7f8f6" }}>
                        <td style={{ padding: "12px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <div className="avatar avatar-small">
                              {student.name[0].toUpperCase()}
                            </div>
                            <span style={{ fontSize: "11px", fontWeight: "600", color: "#33423a" }}>
                              {student.name}
                            </span>
                          </div>
                        </td>
                        <td style={{ padding: "12px", fontSize: "11px", color: "#65746c" }}>
                          {student.email}
                        </td>
                        <td style={{ padding: "12px" }}>
                          <span style={{
                            padding: "4px 10px",
                            borderRadius: "5px",
                            fontSize: "9px",
                            fontWeight: "700",
                            letterSpacing: "0.3px",
                            background: student.role === "admin" ? "#fff4ed" : "#f1f5f1",
                            color: student.role === "admin" ? "#b86332" : "#558563",
                          }}>
                            {student.role.toUpperCase()}
                          </span>
                        </td>
                        <td style={{ padding: "12px" }}>
                          <span style={{
                            padding: "4px 10px",
                            borderRadius: "5px",
                            fontSize: "9px",
                            fontWeight: "700",
                            letterSpacing: "0.3px",
                            background: student.status === "active" ? "#edf5ef" : "#fff1f0",
                            color: student.status === "active" ? "#4f8261" : "#a45f51",
                          }}>
                            {student.status.toUpperCase()}
                          </span>
                        </td>
                        <td style={{ padding: "12px", fontSize: "10px", color: "#9aad9f" }}>
                          {new Date(student.created_at).toLocaleDateString()}
                        </td>
                        <td style={{ padding: "12px" }}>
                          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                            <select
                              value={student.role}
                              onChange={(e) => updateUserRole(student.id, e.target.value)}
                              style={{
                                padding: "6px 10px",
                                border: "1px solid #e8ece8",
                                borderRadius: "6px",
                                fontSize: "10px",
                                cursor: "pointer",
                                outline: "none",
                                background: "#fff",
                              }}
                            >
                              <option value="member">Member</option>
                              <option value="admin">Admin</option>
                            </select>
                            <select
                              value={student.status}
                              onChange={(e) => updateUserStatus(student.id, e.target.value)}
                              style={{
                                padding: "6px 10px",
                                border: "1px solid #e8ece8",
                                borderRadius: "6px",
                                fontSize: "10px",
                                cursor: "pointer",
                                outline: "none",
                                background: "#fff",
                              }}
                            >
                              <option value="active">Active</option>
                              <option value="suspended">Suspended</option>
                              <option value="deleted">Deleted</option>
                            </select>
                            <button
                              onClick={() => viewUserDetails(student.id)}
                              className="sign-in-button"
                              style={{ padding: "6px 12px", fontSize: "10px", minHeight: "auto" }}
                            >
                              View
                            </button>
                            <button
                              onClick={() => deleteUser(student.id, student.name)}
                              style={{
                                padding: "6px 12px",
                                background: "#fff",
                                color: "#d77769",
                                border: "1px solid #f2d7d0",
                                borderRadius: "6px",
                                fontSize: "10px",
                                fontWeight: "600",
                                cursor: "pointer",
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {studentPage < studentPages && (
                <button
                  type="button"
                  onClick={() => void loadMoreStudents()}
                  disabled={loadingMoreStudents}
                  className="sign-in-button"
                  style={{ marginTop: "16px" }}
                >
                  {loadingMoreStudents ? "Loading users..." : "Load more users"}
                </button>
              )}
            </div>
          )}

          {activeTab === "courses" && (
            <CoursesManagement
              onSelectCourse={setSelectedCourseId}
              onManageLessons={(courseId) => {
                setSelectedCourseId(courseId);
                selectTab("lessons");
              }}
              onCoursesChanged={(courseId) => {
                setSelectedCourseId(courseId);
                void loadData();
              }}
            />
          )}

          {activeTab === "classes" && (
            <AdvancedClassManagement />
          )}

          {activeTab === "lessons" && (
            selectedCourseId ? (
              <LessonManagement courseId={selectedCourseId} />
            ) : (
              <div className="admin-empty-state">
                <Icon name="journal" size={24} />
                <h2>Select a course to manage lessons</h2>
                <p>Choose a course above, or create one before adding lessons.</p>
                {courses.length === 0 && <button className="primary-button" type="button" onClick={() => selectTab("courses")}>Go to courses</button>}
              </div>
            )
          )}

          {activeTab === "quizzes" && (
            selectedCourseId ? (
              <QuizAssignmentManagement courseId={selectedCourseId} />
            ) : (
              <div className="admin-empty-state">
                <Icon name="check" size={24} />
                <h2>Select a course to manage assessments</h2>
                <p>Choose a course above, or create one before adding quizzes and assignments.</p>
                {courses.length === 0 && <button className="primary-button" type="button" onClick={() => selectTab("courses")}>Go to courses</button>}
              </div>
            )
          )}

          {activeTab === "enrollments" && (
            <EnrollmentManagement courseId={selectedCourseId ?? undefined} />
          )}

          {activeTab === "progress" && (
            <ProgressTracking courseId={selectedCourseId ?? undefined} />
          )}

          {activeTab === "billing" && (
            <div style={{
              background: "#fff",
              border: "1px solid #eaeeea",
              borderRadius: "12px",
              padding: "32px",
            }}>
              <h2 style={{ margin: "0 0 32px 0", fontSize: "16px", fontWeight: "600", color: "#1d2a25" }}>
                Payment Overview
              </h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "24px" }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "36px", fontWeight: "600", color: "#4f8261", marginBottom: "8px", letterSpacing: "-1px" }}>
                    {stats?.payments.confirmed || 0}
                  </div>
                  <div style={{ fontSize: "11px", color: "#8b968f", marginBottom: "8px" }}>Confirmed Payments</div>
                  <div style={{ fontSize: "18px", fontWeight: "600", color: "#6bb998" }}>
                    {formatPaymentTotals(stats?.payments.revenueByCurrency)}
                  </div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "36px", fontWeight: "600", color: "#b8a768", marginBottom: "8px", letterSpacing: "-1px" }}>
                    {stats?.payments.pending || 0}
                  </div>
                  <div style={{ fontSize: "11px", color: "#8b968f", marginBottom: "8px" }}>Pending Payments</div>
                  <div style={{ fontSize: "18px", fontWeight: "600", color: "#b8a768" }}>
                    {formatPaymentTotals(stats?.payments.pendingByCurrency)}
                  </div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "36px", fontWeight: "600", color: "#d77769", marginBottom: "8px", letterSpacing: "-1px" }}>
                    {stats?.payments.failed || 0}
                  </div>
                  <div style={{ fontSize: "11px", color: "#8b968f", marginBottom: "8px" }}>Failed Payments</div>
                  <div style={{ fontSize: "10px", color: "#9aad9f" }}>Needs Review</div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "community" && (
            <CommunityManagement />
          )}

          {activeTab === "signals" && (
            <SignalsWorkspace isAdmin />
          )}

          {activeTab === "bots" && <BotsManagement />}

          {activeTab === "bot-sales" && <BotSalesDashboard />}

          {activeTab === "support" && <SupportInbox />}

          {activeTab === "notifications" && <NotificationControls />}

          {activeTab === "social-links" && <SocialLinksManagement />}

          <footer className="footer">
            <span>AmazonFX <span className="footer-separator">·</span> Admin Control Panel</span>
            <span>Manage. Monitor. Optimize.</span>
          </footer>
        </div>
      </main>

      {/* User Details Modal */}
      {showUserModal && selectedUser && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0, 0, 0, 0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
        }}
        onClick={() => setShowUserModal(false)}
        >
          <div style={{
            background: "#fff",
            borderRadius: "16px",
            padding: "32px",
            maxWidth: "600px",
            width: "90%",
            maxHeight: "80vh",
            overflowY: "auto",
            boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
          }}
          onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px" }}>
              <div>
                <h2 style={{ margin: "0 0 8px 0", fontSize: "20px", fontWeight: "600", color: "#1d2a25" }}>
                  User Details
                </h2>
                <p style={{ margin: 0, fontSize: "12px", color: "#8b968f" }}>
                  Complete user information and activity
                </p>
              </div>
              <button
                onClick={() => setShowUserModal(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  fontSize: "24px",
                  cursor: "pointer",
                  color: "#8b968f",
                  padding: "0",
                  width: "32px",
                  height: "32px",
                  borderRadius: "6px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                ×
              </button>
            </div>

            {/* User Info Card */}
            <div style={{
              background: "#f7f8f6",
              borderRadius: "12px",
              padding: "24px",
              marginBottom: "24px",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "20px" }}>
                <div className="avatar" style={{ width: "64px", height: "64px", fontSize: "24px" }}>
                  {selectedUser.name[0].toUpperCase()}
                </div>
                <div>
                  <h3 style={{ margin: "0 0 4px 0", fontSize: "18px", fontWeight: "600", color: "#1d2a25" }}>
                    {selectedUser.name}
                  </h3>
                  <p style={{ margin: "0 0 8px 0", fontSize: "12px", color: "#8b968f" }}>
                    {selectedUser.email}
                  </p>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <span style={{
                      padding: "4px 10px",
                      borderRadius: "5px",
                      fontSize: "9px",
                      fontWeight: "700",
                      background: selectedUser.role === "admin" ? "#fff4ed" : "#f1f5f1",
                      color: selectedUser.role === "admin" ? "#b86332" : "#558563",
                    }}>
                      {selectedUser.role.toUpperCase()}
                    </span>
                    <span style={{
                      padding: "4px 10px",
                      borderRadius: "5px",
                      fontSize: "9px",
                      fontWeight: "700",
                      background: selectedUser.status === "active" ? "#edf5ef" : "#fff1f0",
                      color: selectedUser.status === "active" ? "#4f8261" : "#a45f51",
                    }}>
                      {selectedUser.status.toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>

              {/* User Stats */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "16px" }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "24px", fontWeight: "600", color: "#6bb998", marginBottom: "4px" }}>
                    {selectedUser.enrollment_count || 0}
                  </div>
                  <div style={{ fontSize: "10px", color: "#8b968f" }}>Enrollments</div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "24px", fontWeight: "600", color: "#7da1ba", marginBottom: "4px" }}>
                    {new Date(selectedUser.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                  </div>
                  <div style={{ fontSize: "10px", color: "#8b968f" }}>Joined</div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "24px", fontWeight: "600", color: "#b8a768", marginBottom: "4px" }}>
                    {selectedUser.last_login ? new Date(selectedUser.last_login).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Never'}
                  </div>
                  <div style={{ fontSize: "10px", color: "#8b968f" }}>Last Login</div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
              <button
                onClick={() => {
                  if (selectedUser.status === "active") {
                    updateUserStatus(selectedUser.id, "suspended");
                  } else {
                    updateUserStatus(selectedUser.id, "active");
                  }
                }}
                style={{
                  padding: "10px 20px",
                  background: selectedUser.status === "active" ? "#fff4ed" : "#edf5ef",
                  color: selectedUser.status === "active" ? "#b86332" : "#4f8261",
                  border: `1px solid ${selectedUser.status === "active" ? "#f2d7d0" : "#c6d9ca"}`,
                  borderRadius: "8px",
                  fontSize: "12px",
                  fontWeight: "600",
                  cursor: "pointer",
                }}
              >
                {selectedUser.status === "active" ? "Suspend User" : "Activate User"}
              </button>
              <button
                onClick={() => deleteUser(selectedUser.id, selectedUser.name)}
                style={{
                  padding: "10px 20px",
                  background: "#fff1f0",
                  color: "#d77769",
                  border: "1px solid #f2d7d0",
                  borderRadius: "8px",
                  fontSize: "12px",
                  fontWeight: "600",
                  cursor: "pointer",
                }}
              >
                Delete User
              </button>
              <button
                onClick={() => setShowUserModal(false)}
                className="sign-in-button"
                style={{ padding: "10px 20px", fontSize: "12px", minHeight: "auto" }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
