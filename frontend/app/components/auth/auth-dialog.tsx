import { useState, type FormEvent } from "react";
import { API_URL } from "../../lib/api";
import { setAuthToken } from "../../lib/auth-utils";
import type { Account } from "../../types";
import { BrandMark } from "../ui/brand-mark";
import { Icon } from "../ui/icon";
import { GoogleSignInButton } from "./google-signin-button";

function PasswordVisibilityToggle({
  visible,
  controls,
  onToggle,
}: {
  visible: boolean;
  controls: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="auth-password-toggle"
      aria-label={visible ? "Hide password" : "Show password"}
      aria-controls={controls}
      aria-pressed={visible}
      onClick={onToggle}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
        {visible && <path d="m3 3 18 18" />}
      </svg>
    </button>
  );
}

export function AuthDialog({ onClose, onAuthenticated }: { onClose: () => void; onAuthenticated: (account: Account) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [forgotPassword, setForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotMessage, setForgotMessage] = useState("");
  const [googleCredential, setGoogleCredential] = useState("");

  async function signInWithGoogle(credential: string, code?: string) {
    setError("");
    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/google`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential, ...(code ? { twoFactorCode: code } : {}) }),
      });
      const result = await response.json() as { user?: Account; token?: string; error?: string; requiresTwoFactor?: boolean };
      if (response.status === 202 && result.requiresTwoFactor) {
        setGoogleCredential(credential);
        setRequiresTwoFactor(true);
        setTwoFactorCode("");
        return;
      }
      if (!response.ok || !result.user) throw new Error(result.error ?? "Could not sign in with Google.");
      if (result.token) setAuthToken(result.token);
      onAuthenticated(result.user);
    } catch (signInError) {
      setError(signInError instanceof TypeError
        ? "Network connection failed. Check your connection and retry."
        : signInError instanceof Error ? signInError.message : "Could not complete Google sign-in.");
    } finally {
      setSubmitting(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");

    // Validate password confirmation for registration
    if (mode === "register") {
      const confirmPassword = String(form.get("confirmPassword") ?? "");
      
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }
    
    setSubmitting(true);
    const body: Record<string, string> = {
      email: email,
      password: password,
    };
    if (requiresTwoFactor) body.twoFactorCode = twoFactorCode;
    if (mode === "register") body.name = String(form.get("name") ?? "");

    try {
      const response = await fetch(`${API_URL}/api/auth/${mode}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json() as { user?: Account; token?: string; error?: string; requiresTwoFactor?: boolean };
      if (response.status === 202 && result.requiresTwoFactor) {
        setRequiresTwoFactor(true);
        setError("");
        return;
      }
      if (!response.ok || !result.user) throw new Error(result.error ?? "Could not sign in.");
      if (result.token) setAuthToken(result.token);
      onAuthenticated(result.user);
    } catch (submitError) {
      if (submitError instanceof TypeError) {
        setError("Network connection failed. Check your mobile connection and retry.");
      } else {
        setError(submitError instanceof Error ? submitError.message : "Could not reach the AmazonFX API.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="auth-close" onClick={onClose} aria-label="Close sign in">×</button>
        <BrandMark />
        <span className="eyebrow dark-eyebrow auth-eyebrow">YOUR LEARNING SPACE</span>
        <h2 id="auth-title">{forgotPassword ? "Reset your password." : requiresTwoFactor ? "Two-factor verification." : mode === "login" ? "Welcome back." : "Create your account."}</h2>
        <p className="auth-intro">{forgotPassword ? "Enter your account email to request reset instructions." : requiresTwoFactor ? "Enter the six-digit code from your authenticator app." : mode === "login" ? "Sign in to continue your learning journey." : "Start learning, practicing, and tracking your progress."}</p>
        {requiresTwoFactor && googleCredential ? (
          <form className="auth-form" onSubmit={(event) => {
            event.preventDefault();
            void signInWithGoogle(googleCredential, twoFactorCode);
          }}>
            <label>Authenticator code<input name="googleTwoFactorCode" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required minLength={6} maxLength={6} value={twoFactorCode} onChange={(event) => setTwoFactorCode(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="primary-button auth-submit" disabled={submitting}>{submitting ? "Please wait…" : "Verify code"} <Icon name="arrow" size={15} /></button>
          </form>
        ) : forgotPassword ? (
          <form className="auth-form" onSubmit={async (event) => {
            event.preventDefault();
            setSubmitting(true);
            setForgotMessage("");
            setError("");
            try {
              const response = await fetch(`${API_URL}/api/auth/password-reset/request`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: forgotEmail }),
              });
              const result = await response.json() as { message?: string; error?: string };
              if (!response.ok) throw new Error(result.error ?? "Could not request a password reset.");
              setForgotMessage(result.message ?? "If an account exists, reset instructions have been sent.");
            } catch (resetError) {
              setError(resetError instanceof Error ? resetError.message : "Could not request a password reset.");
            } finally {
              setSubmitting(false);
            }
          }}>
            <label>Email address<input name="reset-email" type="email" autoComplete="email" required value={forgotEmail} onChange={(event) => setForgotEmail(event.target.value)} /></label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            {forgotMessage && <p className="auth-intro" role="status">{forgotMessage}</p>}
            <button className="primary-button auth-submit" disabled={submitting}>{submitting ? "Sending…" : "Send reset link"}</button>
            <button type="button" className="auth-switch" onClick={() => { setForgotPassword(false); setForgotMessage(""); setError(""); }}>Back to sign in</button>
          </form>
        ) : (
          <>
            <div className="auth-google-section">
              <GoogleSignInButton
                disabled={submitting || requiresTwoFactor}
                onCredential={(credential) => { void signInWithGoogle(credential); }}
                onLoadError={setError}
              />
              <span className="auth-google-divider">or continue with email</span>
            </div>
            <form className="auth-form" onSubmit={submit}>
              {mode === "register" && <label>Your name<input name="name" autoComplete="name" required minLength={2} maxLength={80} /></label>}
              <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
              <label>Password
                <span className="auth-password-field">
                  <input id="auth-password" name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "register" ? "Enter password" : ""} required minLength={8} maxLength={128} />
                  <PasswordVisibilityToggle
                    visible={showPassword}
                    controls="auth-password"
                    onToggle={() => setShowPassword((visible) => !visible)}
                  />
                </span>
                {mode === "register" && <small>Use at least 8 characters (up to 72 UTF-8 bytes).</small>}
              </label>
              {mode === "register" && (
                <label>Confirm Password
                  <span className="auth-password-field">
                    <input id="auth-confirm-password" name="confirmPassword" type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" placeholder="Re-enter password" required minLength={8} maxLength={128} />
                    <PasswordVisibilityToggle
                      visible={showConfirmPassword}
                      controls="auth-confirm-password"
                      onToggle={() => setShowConfirmPassword((visible) => !visible)}
                    />
                  </span>
                </label>
              )}
              {requiresTwoFactor && <label>Authenticator code<input name="twoFactorCode" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required minLength={6} maxLength={6} value={twoFactorCode} onChange={(event) => setTwoFactorCode(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label>}
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="primary-button auth-submit" disabled={submitting}>{submitting ? "Please wait…" : requiresTwoFactor ? "Verify code" : mode === "login" ? "Sign in" : "Create account"} <Icon name="arrow" size={15} /></button>
            </form>
          </>
        )}
        {mode === "login" && !forgotPassword && !requiresTwoFactor && <button type="button" className="auth-forgot-link" onClick={() => setForgotPassword(true)}>Forgot password?</button>}
        {!requiresTwoFactor && <p className="auth-switch">{mode === "login" ? "New to AmazonFX?" : "Already have an account?"} <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>{mode === "login" ? "Create an account" : "Sign in"}</button></p>}
        <p className="auth-disclaimer">Educational platform only. Trading involves substantial risk.</p>
      </section>
    </div>
  );
}
