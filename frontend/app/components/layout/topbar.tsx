import { useEffect, useState } from "react";
import type { Account } from "../../types";
import { Icon } from "../ui/icon";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";

export function Topbar({
  active,
  account,
  apiReady,
  accountError,
  theme,
  sidebarCollapsed,
  onThemeChange,
  onToggleSidebar,
  onSelect,
  onSignIn,
  onSignOut,
  onEditProfile,
}: {
  active: string;
  account: Account | null;
  apiReady: boolean;
  accountError: string;
  theme: "light" | "dark";
  sidebarCollapsed: boolean;
  onThemeChange: (theme: "light" | "dark") => void;
  onToggleSidebar: () => void;
  onSelect: (label: string) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onEditProfile: () => void;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");
  const displayName = active === "Community" ? account?.public_id ?? "FX Member" : account?.name;
  const avatarLabel = active === "Community"
    ? (displayName ?? "FX").slice(-2)
    : displayName?.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  useEffect(() => {
    if (!account) {
      setUnreadCount(null);
      return;
    }

    let active = true;
    let requesting = false;
    const fetchUnreadCount = async () => {
      if (requesting || document.visibilityState !== "visible") return;
      requesting = true;
      try {
        const response = await fetch(`${API_URL}/api/notifications/unread`, {
          credentials: "include",
          headers: getAuthHeaders(),
        });
        if (!response.ok) throw new Error("Could not load notifications.");
        const data = await response.json() as { unread_count: number };
        if (active) setUnreadCount(data.unread_count);
      } catch (error) {
        console.error("Failed to fetch unread notifications:", error);
        if (active) setUnreadCount(null);
      } finally {
        requesting = false;
      }
    };

    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void fetchUnreadCount();
    };
    void fetchUnreadCount();
    const interval = window.setInterval(() => void fetchUnreadCount(), 60000);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [account?.id]);

  return (
    <>
      <header className="topbar">
        <div className="topbar-leading">
          <button
            className="topbar-icon sidebar-toggle"
            type="button"
            aria-label={sidebarCollapsed ? "Open navigation sidebar" : "Hide navigation sidebar"}
            aria-expanded={!sidebarCollapsed}
            aria-controls="dashboard-sidebar"
            title={sidebarCollapsed ? "Open navigation sidebar" : "Hide navigation sidebar"}
            onClick={onToggleSidebar}
          >
            <Icon name="sidebar" size={18} />
          </button>
          <div className="breadcrumb"><span>Workspace</span><Icon name="chevron" size={14} /><strong>{active}</strong></div>
        </div>
        <div className="topbar-actions">
          <span className={`api-status${apiReady ? " ready" : ""}`} role="status"><span />{apiReady ? "Connected" : "API offline"}</span>
          <div className="theme-toggle" role="group" aria-label="Dashboard appearance">
            <button
              type="button"
              className={theme === "light" ? "active" : ""}
              aria-pressed={theme === "light"}
              onClick={() => onThemeChange("light")}
              title="Use light mode"
            >
              <span className="theme-toggle-icon theme-sun" aria-hidden="true" />
              <span>Light</span>
            </button>
            <button
              type="button"
              className={theme === "dark" ? "active" : ""}
              aria-pressed={theme === "dark"}
              onClick={() => onThemeChange("dark")}
              title="Use dark mode"
            >
              <span className="theme-toggle-icon theme-moon" aria-hidden="true" />
              <span>Dark</span>
            </button>
          </div>
          <button className={`topbar-icon topbar-search${searchOpen ? " topbar-icon-active" : ""}`} aria-label="Search" aria-expanded={searchOpen} onClick={() => { setSearchOpen(!searchOpen); setSearchMessage(""); }}><Icon name="search" size={18} /></button>
          <button
            className={`topbar-icon${active === "Notifications" ? " topbar-icon-active" : ""}`}
            aria-label={unreadCount === null ? "Notifications" : `Notifications, ${unreadCount} unread`}
            title={unreadCount === null ? "Open notifications" : `${unreadCount} unread notifications`}
            onClick={() => onSelect("Notifications")}
          >
            <Icon name="bell" size={18} />
            {unreadCount !== null && unreadCount > 0 && <span className="notification-dot">{unreadCount > 99 ? "99+" : unreadCount}</span>}
          </button>
          {account && <button className="topbar-signout" type="button" aria-label="Log out" onClick={onSignOut}><Icon name="logout" size={16} /><span>Log out</span></button>}
          <span className="topbar-divider" />
          {account
            ? <div className="account-menu-wrap">
                <button className="topbar-profile" onClick={() => setAccountMenuOpen(!accountMenuOpen)} aria-label="Open account menu" aria-expanded={accountMenuOpen}><span className="avatar avatar-small">{avatarLabel}</span><span>{displayName}</span><Icon name="chevron" size={14} /></button>
                {accountMenuOpen && <div className="account-popover">
                  <div className="account-popover-heading"><strong>{displayName}</strong><span>{active === "Community" ? "Anonymous member ID" : account.email}</span></div>
                  <button onClick={() => { setAccountMenuOpen(false); onEditProfile(); }}>Edit profile</button>
                  <button onClick={() => { setAccountMenuOpen(false); onSignOut(); }}>Sign out</button>
                </div>}
              </div>
            : <button className="sign-in-button" onClick={onSignIn}>Sign in</button>}
        </div>
      </header>
      {accountError && <div className="account-error" role="alert">{accountError}</div>}
      {searchOpen && (
        <form className="search-panel" onSubmit={(event) => {
          event.preventDefault();
          const query = new FormData(event.currentTarget).get("search")?.toString().trim().toLowerCase();
          const destinations = ["Overview", "Classes", "Courses", "Markets", "Trading journal", "Trading tools", "Bots", "Community", "Notifications", "Settings"];
          const destination = destinations.find((label) => label.toLowerCase().includes(query ?? ""));
          if (destination && query) {
            onSelect(destination);
            setSearchOpen(false);
            setSearchMessage("");
          } else setSearchMessage(query ? "No matching section. Try courses, markets, or tools." : "Enter a section to search.");
        }}>
          <Icon name="search" size={17} />
          <input autoFocus name="search" placeholder="Search sections (e.g. courses, markets)..." aria-label="Search workspace sections" onChange={() => setSearchMessage("")} />
          <button type="submit">Search</button>
          <button type="button" onClick={() => { setSearchOpen(false); setSearchMessage(""); }}>Close</button>
          {searchMessage && <span className="search-message" role="status">{searchMessage}</span>}
        </form>
      )}
    </>
  );
}
