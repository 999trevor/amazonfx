import { API_URL } from "./api";

/**
 * Performs a complete logout:
 * 1. Calls backend logout endpoint to clear session cookie
 * 2. Clears all localStorage items
 * 3. Clears all sessionStorage items
 * 4. Redirects to home page
 */
export async function performLogout(redirectCallback?: () => void): Promise<void> {
  try {
    // Call backend logout endpoint to clear session cookie
    await fetch(`${API_URL}/api/auth/logout`, {
      method: "POST",
      credentials: "include", // Important: include credentials to send cookies
    });
  } catch (error) {
    console.error("Logout error:", error);
    // Continue with cleanup even if logout fails
  }

  try {
    // Clear all localStorage items
    localStorage.clear();
  } catch (error) {
    console.error("Failed to clear localStorage:", error);
  }

  try {
    // Clear all sessionStorage items
    sessionStorage.clear();
  } catch (error) {
    console.error("Failed to clear sessionStorage:", error);
  }

  // Clear specific auth-related cookies manually (in case backend didn't clear them)
  clearAuthCookies();

  // Clear React component state by reloading window
  // This ensures all components reinitialize with fresh state
  setTimeout(() => {
    if (redirectCallback) {
      redirectCallback();
    } else {
      window.location.href = "/";
    }
  }, 100);
}

/**
 * Manually clear auth-related cookies by setting them to expire immediately
 */
function clearAuthCookies(): void {
  // List of known auth cookie names
  const cookieNames = ["afx_session", "authToken", "sessionId"];

  cookieNames.forEach((name) => {
    // Set cookie to expire in the past
    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/api;`;
  });
}

/**
 * Check if user is authenticated by verifying token in localStorage or cookies
 */
export function isAuthenticatedLocal(): boolean {
  try {
    const token = localStorage.getItem("authToken");
    return !!token;
  } catch {
    return false;
  }
}

/**
 * Get stored auth token
 */
export function getAuthToken(): string | null {
  try {
    return localStorage.getItem("authToken");
  } catch {
    return null;
  }
}

export function getAuthHeaders(): Record<string, string> {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function authenticatedFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const authHeaders = getAuthHeaders();
  if (!headers.has("Authorization") && authHeaders.Authorization) {
    headers.set("Authorization", authHeaders.Authorization);
  }
  return fetch(input, {
    ...init,
    credentials: init.credentials ?? "include",
    headers,
  }).then((response) => {
    if (response.status === 401 && typeof window !== "undefined") {
      clearAuthData();
      window.location.assign("/");
    }
    return response;
  });
}

/**
 * Store auth token
 */
export function setAuthToken(token: string): void {
  try {
    localStorage.setItem("authToken", token);
  } catch (error) {
    console.error("Failed to store auth token:", error);
  }
}

/**
 * Remove auth token
 */
export function removeAuthToken(): void {
  try {
    localStorage.removeItem("authToken");
  } catch (error) {
    console.error("Failed to remove auth token:", error);
  }
}

/**
 * Store user data
 */
export function setUserData(user: any): void {
  try {
    localStorage.setItem("userData", JSON.stringify(user));
  } catch (error) {
    console.error("Failed to store user data:", error);
  }
}

/**
 * Get stored user data
 */
export function getUserData(): any | null {
  try {
    const data = localStorage.getItem("userData");
    return data ? JSON.parse(data) : null;
  } catch (error) {
    console.error("Failed to retrieve user data:", error);
    return null;
  }
}

/**
 * Remove user data
 */
export function removeUserData(): void {
  try {
    localStorage.removeItem("userData");
  } catch (error) {
    console.error("Failed to remove user data:", error);
  }
}

/**
 * Clear all authentication data (called on logout)
 */
export function clearAuthData(): void {
  removeAuthToken();
  removeUserData();
  clearAuthCookies();
}
