import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import { API_URL } from "../../lib/api";
import { clearAuthData, getAuthHeaders } from "../../lib/auth-utils";
import type { Account } from "../../types";

interface AuthGuardProps {
  children: ReactNode;
  requireAdmin?: boolean;
  onAuthenticated?: (user: Account) => void;
  loading?: ReactNode;
  fallback?: ReactNode;
}

/**
 * AuthGuard component - Protects routes by verifying authentication
 * Redirects to login if not authenticated or token is expired
 * Redirects to home if admin is required but user isn't admin
 */
export function AuthGuard({
  children,
  requireAdmin = false,
  onAuthenticated,
  loading = <LoadingScreen />,
  fallback = null,
}: AuthGuardProps) {
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState<Account | null>(null);
  const [verificationError, setVerificationError] = useState("");

  const verifyAuth = useCallback(async (signal?: AbortSignal, preserveCurrentView = false) => {
    try {
      const meResponse = await fetch(`${API_URL}/api/auth/me`, {
        credentials: "include",
        headers: getAuthHeaders(),
        signal,
      });

      if (signal?.aborted) return;

      if (meResponse.status === 401) {
        clearAuthData();
        setIsAuthenticated(false);
        setUser(null);
        setVerificationError("");
        setIsLoading(false);
        navigate("/", { replace: true });
        return;
      }

      if (!meResponse.ok) {
        throw new Error(`Session verification returned HTTP ${meResponse.status}.`);
      }

      const data = await meResponse.json();
      const userData = data.user as Account;

      if (requireAdmin && userData.role !== "admin") {
        setIsAuthenticated(false);
        setUser(null);
        setIsLoading(false);
        navigate("/", { replace: true });
        return;
      }

      setUser(userData);
      setIsAuthenticated(true);
      setVerificationError("");
      onAuthenticated?.(userData);
      setIsLoading(false);
    } catch (error) {
      if (signal?.aborted) return;
      console.error("Auth verification failed:", error);
      const message = "We couldn’t verify your session right now. Check your connection and try again.";
      setVerificationError(message);
      if (!preserveCurrentView) {
        setIsAuthenticated(false);
        setUser(null);
      }
      setIsLoading(false);
    }
  }, [navigate, onAuthenticated, requireAdmin]);

  useEffect(() => {
    let verificationController = new AbortController();
    const revalidate = (preserveCurrentView = false) => {
      verificationController.abort();
      verificationController = new AbortController();
      if (!preserveCurrentView) setIsLoading(true);
      void verifyAuth(verificationController.signal, preserveCurrentView);
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== "authToken") return;

      if (event.newValue === null) {
        verificationController.abort();
        setIsAuthenticated(false);
        setUser(null);
        setIsLoading(false);
        navigate("/", { replace: true });
        return;
      }

      revalidate();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      revalidate(true);
    };

    void verifyAuth(verificationController.signal);
    window.addEventListener("storage", handleStorage);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      verificationController.abort();
      window.removeEventListener("storage", handleStorage);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [navigate, verifyAuth]);

  // Still loading - show loading screen
  if (isLoading) {
    return <>{loading}</>;
  }

  // Not authenticated - show fallback or nothing
  if (!isAuthenticated) {
    if (!verificationError) return <>{fallback}</>;
    return (
      <div style={{ alignItems: "center", background: "#15151c", color: "#f4f2fa", display: "flex", justifyContent: "center", minHeight: "100vh", padding: 24 }}>
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <h1 style={{ fontSize: 20, margin: "0 0 10px" }}>Session check unavailable</h1>
          <p style={{ color: "#aaa7b7", fontSize: 14, lineHeight: 1.6 }}>{verificationError} Your session has not been cleared.</p>
          <button
            type="button"
            onClick={() => {
              setVerificationError("");
              setIsLoading(true);
              void verifyAuth();
            }}
            style={{ background: "#8b5cf6", border: 0, borderRadius: 8, color: "#fff", cursor: "pointer", font: "inherit", fontWeight: 700, minHeight: 42, padding: "0 18px" }}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  // Authenticated - render children with user context available
  return (
    <>
      {children}
      {verificationError && (
        <div
          role="status"
          style={{ alignItems: "center", background: "#292337", border: "1px solid rgba(184, 155, 255, .35)", borderRadius: 9, bottom: 16, boxShadow: "0 8px 26px rgba(0, 0, 0, .28)", color: "#eee9fb", display: "flex", flexWrap: "wrap", fontSize: 12, gap: 12, justifyContent: "space-between", left: "50%", maxWidth: "calc(100vw - 32px)", padding: "11px 14px", position: "fixed", transform: "translateX(-50%)", width: 520, zIndex: 1500 }}
        >
          <span>{verificationError} You can continue working.</span>
          <button
            type="button"
            onClick={() => void verifyAuth(undefined, true)}
            style={{ background: "transparent", border: "1px solid rgba(184, 155, 255, .45)", borderRadius: 6, color: "#d5c6ff", cursor: "pointer", font: "inherit", fontWeight: 700, minHeight: 30, padding: "0 10px" }}
          >
            Retry
          </button>
        </div>
      )}
    </>
  );
}

/**
 * Hook to check authentication status
 */
export function useAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<Account | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await fetch(`${API_URL}/api/auth/me`, {
          credentials: "include",
          headers: getAuthHeaders(),
          signal: AbortSignal.timeout(15000),
        });

        if (response.ok) {
          const data = await response.json();
          setUser(data.user);
          setIsAuthenticated(true);
        } else {
          // Clear auth data if session is invalid
          clearAuthData();
          setIsAuthenticated(false);
        }
      } catch (error) {
        clearAuthData();
        setIsAuthenticated(false);
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();
  }, []);

  return { isAuthenticated, user, isLoading };
}

/**
 * Hook to validate session on app startup
 * Clears all auth data if session is invalid
 */
export function useSessionValidation() {
  const [sessionValid, setSessionValid] = useState<boolean | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    const validateSession = async () => {
      try {
        const response = await fetch(`${API_URL}/api/auth/check-auth`, {
          credentials: "include",
          headers: getAuthHeaders(),
          signal: AbortSignal.timeout(15000),
        });

        if (response.ok) {
          setSessionValid(true);
        } else {
          // Session invalid - clear all auth data
          clearAuthData();
          setSessionValid(false);
        }
      } catch (error) {
        console.error("Session validation failed:", error);
        clearAuthData();
        setSessionValid(false);
      } finally {
        setIsChecking(false);
      }
    };

    validateSession();
  }, []);

  return { sessionValid, isChecking };
}

/**
 * Simple loading screen component
 */
function LoadingScreen() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100vh",
        background: "#000",
      }}
    >
      <div style={{ textAlign: "center", color: "#d4a574" }}>
        <div style={{ fontSize: "48px", marginBottom: "16px" }}>⏳</div>
        <div style={{ fontSize: "18px", fontWeight: "600" }}>Verifying session...</div>
        <div style={{ fontSize: "14px", color: "#999", marginTop: "8px" }}>
          Please wait while we verify your authentication
        </div>
      </div>
    </div>
  );
}

/**
 * Unauthorized screen component
 */
export function UnauthorizedScreen() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100vh",
        background: "#000",
      }}
    >
      <div style={{ textAlign: "center", color: "#d4a574" }}>
        <div style={{ fontSize: "48px", marginBottom: "16px" }}>🔒</div>
        <div style={{ fontSize: "18px", fontWeight: "600" }}>Access Denied</div>
        <div style={{ fontSize: "14px", color: "#999", marginTop: "8px" }}>
          You are not authorized to access this page
        </div>
      </div>
    </div>
  );
}
