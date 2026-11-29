import { useCallback, useEffect, useState } from "react";
import type { Route } from "./+types/dashboard";
import { ProfileEditor } from "../components/auth/profile-editor";
import { AuthGuard } from "../components/auth/auth-guard";
import { AdvancedClasses } from "../components/classes/advanced-classes";
import { CourseCatalog } from "../components/courses/course-catalog";
import { CommunityWorkspace } from "../components/community/community-workspace";
import { NotificationCenter } from "../components/community/notification-center";
import { SupportCenter } from "../components/support/support-center";
import { MyLearning } from "../components/learning/my-learning";
import { Overview } from "../components/dashboard/overview";
import { MarketPanel } from "../components/dashboard/market-panel";
import { EconomicCalendar } from "../components/dashboard/economic-calendar";
import { SignalsWorkspace } from "../components/dashboard/signals-workspace";
import { BotsStorefront } from "../components/dashboard/bots-storefront";
import { TradingJournal } from "../components/journal/trading-journal";
import { Sidebar } from "../components/layout/sidebar";
import { Topbar } from "../components/layout/topbar";
import { ModulePage } from "../components/modules/module-page";
import { BrandMark } from "../components/ui/brand-mark";
import { Icon } from "../components/ui/icon";
import { TradingTools } from "../components/tools/trading-tools";
import { API_URL } from "../lib/api";
import { performLogout } from "../lib/auth-utils";
import type { Account } from "../types";
import { useNavigate } from "react-router";
import { SecuritySettings } from "../components/auth/security-settings";

type DashboardTheme = "light" | "dark";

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

const defaultDashboardWidgets: DashboardWidgets = {
  accountCards: true,
  metrics: true,
  quickActions: true,
  activity: true,
  courses: true,
  progressChart: true,
  updates: true,
  upgrade: true,
};

const sidebarPreferenceKey = "amazonfx-sidebar-collapsed";
const mobileSidebarQuery = "(max-width: 820px)";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "AmazonFX — Learn. Practice. Improve." },
    { name: "description", content: "Your home for trading education, practice tools, and thoughtful market analysis." },
  ];
}

export default function Dashboard() {
  const navigate = useNavigate();
  
  const [active, setActive] = useState("Overview");
  const [profileOpen, setProfileOpen] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [apiReady, setApiReady] = useState(false);
  const [accountError, setAccountError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const checkReadiness = async () => {
      try {
        const readyResponse = await fetch(`${API_URL}/api/health`, { 
          credentials: "include", 
          signal: controller.signal 
        });
        setApiReady(readyResponse.ok);
      } catch (error: unknown) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setApiReady(false);
        }
      }
    };

    void checkReadiness();
    return () => controller.abort();
  }, []);

  const handleAuthenticated = useCallback((authenticatedAccount: Account) => {
    setAccount(authenticatedAccount);
  }, []);

  useEffect(() => {
    const requestedTab = new URLSearchParams(window.location.search).get("tab");
    const tabs = ["Overview", "Classes", "Courses", "My Learning", "Markets", "Signals", "Trading journal", "Trading tools", "Bots", "Community", "Notifications", "Settings"];
    if (requestedTab && tabs.includes(requestedTab)) setActive(requestedTab);
  }, []);

  async function signOut() {
    setAccountError("");
    try {
      // Use the centralized logout utility
      await performLogout(() => navigate("/", { replace: true }));
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : "Could not sign out.");
    }
  }

  return (
    <AuthGuard onAuthenticated={handleAuthenticated}>
      <DashboardContent 
        active={active}
        setActive={setActive}
        profileOpen={profileOpen}
        setProfileOpen={setProfileOpen}
        account={account}
        setAccount={setAccount}
        apiReady={apiReady}
        accountError={accountError}
        signOut={signOut}
        navigate={navigate}
      />
    </AuthGuard>
  );
}

function DashboardContent({
  active,
  setActive,
  profileOpen,
  setProfileOpen,
  account,
  setAccount,
  apiReady,
  accountError,
  signOut,
  navigate,
}: {
  active: string;
  setActive: (active: string) => void;
  profileOpen: boolean;
  setProfileOpen: (open: boolean) => void;
  account: Account | null;
  setAccount: (account: Account | null) => void;
  apiReady: boolean;
  accountError: string;
  signOut: () => void;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const [theme, setTheme] = useState<DashboardTheme>("light");
  const [widgets, setWidgets] = useState<DashboardWidgets>(defaultDashboardWidgets);
  const [themeChanging, setThemeChanging] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia(mobileSidebarQuery).matches || localStorage.getItem(sidebarPreferenceKey) === "true";
  });

  useEffect(() => {
    const savedTheme = localStorage.getItem("amazonfx-dashboard-theme");
    const savedWidgets = localStorage.getItem("amazonfx-dashboard-widgets");
    if (savedTheme === "dark" || savedTheme === "light") setTheme(savedTheme);
    if (savedWidgets) {
      try {
        setWidgets({ ...defaultDashboardWidgets, ...(JSON.parse(savedWidgets) as Partial<DashboardWidgets>) });
      } catch {
        setWidgets(defaultDashboardWidgets);
      }
    }
  }, []);

  useEffect(() => {
    const mobileSidebar = window.matchMedia(mobileSidebarQuery);
    const syncSidebar = () => {
      setSidebarCollapsed(mobileSidebar.matches || localStorage.getItem(sidebarPreferenceKey) === "true");
    };
    mobileSidebar.addEventListener("change", syncSidebar);
    return () => mobileSidebar.removeEventListener("change", syncSidebar);
  }, []);

  const updateTheme = (nextTheme: DashboardTheme) => {
    if (nextTheme === theme) return;
    setThemeChanging(true);
    setTheme(nextTheme);
    localStorage.setItem("amazonfx-dashboard-theme", nextTheme);
    window.setTimeout(() => setThemeChanging(false), 420);
  };

  const updateWidgets = (key: keyof DashboardWidgets, checked: boolean) => {
    setWidgets((current) => {
      const next = { ...current, [key]: checked };
      localStorage.setItem("amazonfx-dashboard-widgets", JSON.stringify(next));
      return next;
    });
  };

  const toggleSidebar = () => {
    setSidebarCollapsed((current) => {
      const next = !current;
      if (!window.matchMedia(mobileSidebarQuery).matches) {
        localStorage.setItem(sidebarPreferenceKey, String(next));
      }
      return next;
    });
  };

  const selectSidebarItem = (label: string) => {
    setActive(label);
    if (window.matchMedia(mobileSidebarQuery).matches) setSidebarCollapsed(true);
  };

  return (
    <div className={`app-shell${sidebarCollapsed ? " sidebar-collapsed" : ""}${theme === "dark" ? " app-theme-dark" : ""}${themeChanging ? " theme-changing" : ""}`} id="overview">
      {account
        ? <>
            <Sidebar active={active} onSelect={selectSidebarItem} account={account} collapsed={sidebarCollapsed} />
            <main className="main-area">
              <Topbar
                active={active}
                account={account}
                apiReady={apiReady}
                accountError={accountError}
                theme={theme}
                sidebarCollapsed={sidebarCollapsed}
                onThemeChange={updateTheme}
                onToggleSidebar={toggleSidebar}
                onSelect={setActive}
                onSignIn={() => navigate("/")}
                onSignOut={() => void signOut()}
                onEditProfile={() => setProfileOpen(true)}
              />
              <div className="page-content">
                {active === "Overview" && account && <Overview onSelect={setActive} currentUserId={account.id} widgets={widgets} />}
                {active === "Classes" && <ModulePage name="Classes" onSelect={setActive}><AdvancedClasses /></ModulePage>}
                {active === "Courses" && <CourseCatalog />}
                {active === "Community" && account && <CommunityWorkspace currentUserId={account.id} />}
                {active === "Notifications" && <NotificationCenter />}
                {active === "My Learning" && <MyLearning />}
                {active === "Trading journal" && <TradingJournal />}
                {active === "Trading tools" && <TradingTools />}
                {active === "Bots" && <BotsStorefront />}
                {active === "Markets" && (
                  <section className="markets-workspace">
                    <header className="markets-workspace-heading">
                      <span className="eyebrow dark-eyebrow">MARKET WATCH</span>
                      <h1>Markets</h1>
                      <p>Explore live forex and gold prices, flexible candle history, and upcoming economic events.</p>
                    </header>
                    <MarketPanel />
                    <EconomicCalendar />
                  </section>
                )}
                {active === "Signals" && <SignalsWorkspace isAdmin={account?.role === "admin"} />}
                {active === "Settings" && account && (
                  <section className="settings-workspace">
                    <span className="eyebrow dark-eyebrow">YOUR ACCOUNT</span>
                    <h1>Account settings</h1>
                    <p>Manage the name and email used for your AmazonFX account.</p>
                    <article className="settings-account-card">
                      <span className="avatar">{account.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
                      <div><strong>{account.name}</strong><span>{account.email}</span></div>
                      <button className="primary-button" type="button" onClick={() => setProfileOpen(true)}>Edit profile</button>
                    </article>
                    <SecuritySettings />
                    <div className="settings-preferences">
                      <article className="settings-preference-card">
                        <div><span className="eyebrow dark-eyebrow">APPEARANCE</span><h2>Dashboard theme</h2><p>Choose how your workspace looks.</p></div>
                        <div className="settings-theme-options" role="group" aria-label="Dashboard theme">
                          <button className={theme === "light" ? "active" : ""} type="button" onClick={() => updateTheme("light")}>Light</button>
                          <button className={theme === "dark" ? "active" : ""} type="button" onClick={() => updateTheme("dark")}>Dark</button>
                        </div>
                      </article>
                      <article className="settings-preference-card">
                        <div><span className="eyebrow dark-eyebrow">OVERVIEW</span><h2>Dashboard widgets</h2><p>Select the cards shown on your Overview.</p></div>
                        <div className="settings-widget-grid">
                          {([
                            ["accountCards", "Account cards"],
                            ["metrics", "Summary metrics"],
                            ["quickActions", "Quick actions"],
                            ["activity", "Recent activity"],
                            ["courses", "Course progress"],
                            ["progressChart", "Progress chart"],
                            ["updates", "Workspace updates"],
                            ["upgrade", "Learning upgrade"],
                          ] as Array<[keyof DashboardWidgets, string]>).map(([key, label]) => (
                            <label key={key}>
                              <input type="checkbox" checked={widgets[key]} onChange={(event) => updateWidgets(key, event.target.checked)} />
                              <span>{label}</span>
                            </label>
                          ))}
                        </div>
                      </article>
                    </div>
                  </section>
                )}
                {!["Overview", "Classes", "Courses", "Community", "Notifications", "My Learning", "Trading journal", "Trading tools", "Markets", "Signals", "Bots", "Settings"].includes(active) && <ModulePage name={active} onSelect={setActive} />}
                <footer className="footer"><span>AmazonFX <span className="footer-separator">·</span> Different mindset. Same mission.</span><span>Learn. Practice. Analyze. Improve.</span></footer>
              </div>
            </main>
            {account.role !== "admin" && <SupportCenter />}
          </>
        : <main className="dashboard-gate">
            <a href="/" className="landing-brand" aria-label="AmazonFX home"><BrandMark /></a>
            <span className="eyebrow dark-eyebrow">MEMBER SPACE</span>
            <h1>Verifying your session...</h1>
            <p>Please wait while we verify your authentication.</p>
          </main>}
      {profileOpen && account && <ProfileEditor account={account} onClose={() => setProfileOpen(false)} onUpdated={(updated) => { setAccount(updated); setProfileOpen(false); }} />}
    </div>
  );
}
