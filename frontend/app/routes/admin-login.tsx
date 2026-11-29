import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router";
import type { Route } from "./+types/admin-login";
import { API_URL } from "../lib/api";
import { BrandMark } from "../components/ui/brand-mark";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Admin Login — AmazonFX" },
    { name: "description", content: "Administrator access portal." },
  ];
}

export default function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/auth/admin-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password, ...(requiresTwoFactor ? { twoFactorCode } : {}) }),
      });

      const data = await response.json();

      if (response.status === 202 && data.requiresTwoFactor) {
        setRequiresTwoFactor(true);
        setLoading(false);
        return;
      }
      if (!response.ok) {
        setError(data.error || "Login failed");
        setLoading(false);
        return;
      }

      // Store token in localStorage
      if (data.token) {
        localStorage.setItem("authToken", data.token);
      }
      if (data.user) {
        localStorage.setItem("userData", JSON.stringify(data.user));
      }

      // Admin logged in successfully, redirect to admin dashboard
      navigate("/admin");
    } catch (err) {
      setError(err instanceof TypeError
        ? "Network connection failed. Check your mobile connection and retry."
        : "Connection error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "Inter, system-ui, sans-serif",
      padding: "2rem",
    }}>
      <div style={{
        width: "100%",
        maxWidth: "420px",
        background: "rgba(255, 255, 255, 0.05)",
        backdropFilter: "blur(20px)",
        border: "1px solid rgba(212, 175, 55, 0.2)",
        borderRadius: "16px",
        padding: "3rem",
        boxShadow: "0 8px 32px rgba(0, 0, 0, 0.3)",
      }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <BrandMark />
        </div>

        {/* Title */}
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <h1 style={{
            color: "#d4af37",
            fontSize: "1.75rem",
            fontWeight: "700",
            margin: "0 0 0.5rem 0",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "0.5rem"
          }}>
            <span>👑</span> Admin Login
          </h1>
          <p style={{ color: "#999", fontSize: "0.9rem", margin: 0 }}>
            Restricted access for administrators only
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: "1.5rem" }}>
            <label htmlFor="admin-email" style={{
              display: "block",
              color: "#d4af37",
              fontSize: "0.9rem",
              fontWeight: "600",
              marginBottom: "0.5rem"
            }}>
              Admin Email
            </label>
            <input
              id="admin-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
              placeholder="admin@amazonfx.com"
              disabled={loading}
              style={{
                width: "100%",
                padding: "0.875rem",
                background: "rgba(255, 255, 255, 0.05)",
                border: "1px solid rgba(212, 175, 55, 0.3)",
                borderRadius: "8px",
                color: "#fff",
                fontSize: "1rem",
                outline: "none",
                transition: "all 0.3s ease",
              }}
              onFocus={(e) => e.target.style.borderColor = "#d4af37"}
              onBlur={(e) => e.target.style.borderColor = "rgba(212, 175, 55, 0.3)"}
            />
          </div>

          <div style={{ marginBottom: "1.5rem" }}>
            <label htmlFor="admin-password" style={{
              display: "block",
              color: "#d4af37",
              fontSize: "0.9rem",
              fontWeight: "600",
              marginBottom: "0.5rem"
            }}>
              Password
            </label>
            <input
              id="admin-password"
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              disabled={loading}
              style={{
                width: "100%",
                padding: "0.875rem",
                background: "rgba(255, 255, 255, 0.05)",
                border: "1px solid rgba(212, 175, 55, 0.3)",
                borderRadius: "8px",
                color: "#fff",
                fontSize: "1rem",
                outline: "none",
                transition: "all 0.3s ease",
              }}
              onFocus={(e) => e.target.style.borderColor = "#d4af37"}
              onBlur={(e) => e.target.style.borderColor = "rgba(212, 175, 55, 0.3)"}
            />
          </div>

          {requiresTwoFactor && (
            <div style={{ marginBottom: "1.5rem" }}>
              <label htmlFor="admin-two-factor" style={{ display: "block", color: "#d4af37", fontSize: "0.9rem", fontWeight: "600", marginBottom: "0.5rem" }}>Authenticator code</label>
              <input
                id="admin-two-factor"
                name="twoFactorCode"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                minLength={6}
                maxLength={6}
                value={twoFactorCode}
                onChange={(event) => setTwoFactorCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                required
                placeholder="6-digit code"
                style={{ width: "100%", padding: "0.875rem", background: "rgba(255,255,255,.05)", border: "1px solid rgba(212,175,55,.3)", borderRadius: "8px", color: "#fff", fontSize: "1rem" }}
              />
            </div>
          )}

          {error && (
            <div style={{
              background: "rgba(239, 68, 68, 0.1)",
              border: "1px solid rgba(239, 68, 68, 0.3)",
              color: "#ef4444",
              padding: "0.875rem",
              borderRadius: "8px",
              marginBottom: "1.5rem",
              fontSize: "0.9rem",
            }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              padding: "1rem",
              background: loading ? "#666" : "linear-gradient(135deg, #d4af37 0%, #f4d03f 100%)",
              border: "none",
              borderRadius: "8px",
              color: "#000",
              fontSize: "1rem",
              fontWeight: "700",
              cursor: loading ? "not-allowed" : "pointer",
              transition: "all 0.3s ease",
              boxShadow: "0 4px 15px rgba(212, 175, 55, 0.3)",
            }}
            onMouseEnter={(e) => !loading && (e.currentTarget.style.transform = "translateY(-2px)")}
            onMouseLeave={(e) => !loading && (e.currentTarget.style.transform = "translateY(0)")}
          >
            {loading ? "Verifying..." : "Login as Admin"}
          </button>
        </form>

        {/* Back Link */}
        <div style={{ textAlign: "center", marginTop: "2rem" }}>
          <button
            onClick={() => navigate("/")}
            style={{
              background: "transparent",
              border: "none",
              color: "#999",
              fontSize: "0.9rem",
              cursor: "pointer",
              textDecoration: "underline",
            }}
          >
            ← Back to Home
          </button>
        </div>

        {/* Security Notice */}
        <div style={{
          marginTop: "2rem",
          padding: "1rem",
          background: "rgba(212, 175, 55, 0.05)",
          border: "1px solid rgba(212, 175, 55, 0.1)",
          borderRadius: "8px",
          fontSize: "0.75rem",
          color: "#999",
          textAlign: "center",
        }}>
          🔒 Secure admin portal. All login attempts are logged.
        </div>
      </div>
    </div>
  );
}
