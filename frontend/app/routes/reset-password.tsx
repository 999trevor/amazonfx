import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { API_URL } from "../lib/api";
import { BrandMark } from "../components/ui/brand-mark";

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/password-reset/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password }),
      });
      const result = await response.json() as { message?: string; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not reset your password.");
      setMessage(result.message ?? "Password reset successfully.");
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : "Could not reset your password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="reset-password-page">
      <section className="reset-password-card">
        <BrandMark />
        <span className="eyebrow dark-eyebrow">ACCOUNT SECURITY</span>
        <h1>Choose a new password</h1>
        {!token ? <p role="alert" className="auth-error">This password reset link is missing or invalid.</p> : (
          <form className="auth-form" onSubmit={submit}>
            <label>New password<input type="password" minLength={8} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            <label>Confirm password<input type="password" minLength={8} maxLength={128} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label>
            {error && <p role="alert" className="auth-error">{error}</p>}
            {message && <p role="status" className="reset-password-success">{message}</p>}
            <button className="primary-button auth-submit" type="submit" disabled={submitting || Boolean(message)}>{submitting ? "Saving…" : "Reset password"}</button>
          </form>
        )}
        <a className="reset-password-home" href="/">Back to AmazonFX</a>
      </section>
    </main>
  );
}
