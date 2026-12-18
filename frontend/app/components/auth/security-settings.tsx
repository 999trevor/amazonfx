import { useEffect, useState, type FormEvent } from "react";
import { API_URL } from "../../lib/api";
import { getAuthHeaders, performLogout } from "../../lib/auth-utils";

export function SecuritySettings() {
  const [enabled, setEnabled] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [setupSecret, setSetupSecret] = useState("");
  const [setupUrl, setSetupUrl] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API_URL}/api/auth/security-status`, {
      credentials: "include",
      headers: getAuthHeaders(),
    })
      .then(async (response) => response.json())
      .then((data: { enabled?: boolean }) => setEnabled(Boolean(data.enabled)))
      .catch(() => setError("Could not load security settings."))
      .finally(() => setLoadingStatus(false));
  }, []);

  async function startSetup() {
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/auth/2fa/setup`, {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const data = await response.json() as { secret?: string; otpauthUrl?: string; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not start two-factor setup.");
      setSetupSecret(data.secret ?? "");
      setSetupUrl(data.otpauthUrl ?? "");
    } catch (setupError) {
      setError(setupError instanceof Error ? setupError.message : "Could not start two-factor setup.");
    }
  }

  async function verifySetup(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/auth/2fa/verify`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ code }),
      });
      const data = await response.json() as { enabled?: boolean; message?: string; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not enable two-factor authentication.");
      setEnabled(Boolean(data.enabled));
      setSetupSecret("");
      setSetupUrl("");
      setCode("");
      setMessage(data.message ?? "Two-factor authentication enabled.");
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : "Could not verify the authenticator code.");
    }
  }

  async function disableTwoFactor(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/auth/2fa/disable`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ password }),
      });
      const data = await response.json() as { enabled?: boolean; message?: string; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not disable two-factor authentication.");
      setEnabled(Boolean(data.enabled));
      setPassword("");
      setMessage(data.message ?? "Two-factor authentication disabled.");
    } catch (disableError) {
      setError(disableError instanceof Error ? disableError.message : "Could not disable two-factor authentication.");
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    try {
      const response = await fetch(`${API_URL}/api/auth/password`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json() as { message?: string; requiresSignOut?: boolean; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not change the password.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMessage(data.message ?? "Password changed.");
      if (data.requiresSignOut) window.setTimeout(() => void performLogout(() => { window.location.href = "/"; }), 800);
    } catch (passwordError) {
      setError(passwordError instanceof Error ? passwordError.message : "Could not change the password.");
    }
  }

  return (
    <div className="security-settings-grid">
      {error && <p className="security-settings-message error" role="alert">{error}</p>}
      {message && <p className="security-settings-message success" role="status">{message}</p>}
      <article className="settings-preference-card">
        <div><span className="eyebrow dark-eyebrow">PASSWORD</span><h2>Change password</h2><p>Update the password used to sign in.</p></div>
        <form className="security-settings-form" onSubmit={changePassword}>
          <label>Current password<input type="password" minLength={8} maxLength={128} autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /></label>
          <label>New password<input type="password" minLength={8} maxLength={128} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /></label>
          <label>Confirm new password<input type="password" minLength={8} maxLength={128} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label>
          <button className="primary-button" type="submit">Change password</button>
        </form>
      </article>

      <article className="settings-preference-card">
        <div><span className="eyebrow dark-eyebrow">TWO-FACTOR AUTHENTICATION</span><h2>{loadingStatus ? "Checking status…" : enabled ? "Enabled" : "Not enabled"}</h2><p>{enabled ? "Your account requires an authenticator code at sign-in." : "Use an authenticator app for an additional sign-in step."}</p></div>
        {!enabled && !setupSecret && <button className="security-settings-secondary" type="button" onClick={() => void startSetup()} disabled={loadingStatus}>Set up 2FA</button>}
        {!enabled && setupSecret && (
          <form className="security-settings-form" onSubmit={verifySetup}>
            <label>Authenticator setup key<input readOnly value={setupSecret} onFocus={(event) => event.currentTarget.select()} /></label>
            {setupUrl && <a className="security-setup-link" href={setupUrl}>Open authenticator setup link</a>}
            <label>Six-digit code<input type="text" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required /></label>
            <button className="primary-button" type="submit">Verify and enable</button>
          </form>
        )}
        {enabled && (
          <form className="security-settings-form" onSubmit={disableTwoFactor}>
            <label>Account password<input type="password" minLength={8} maxLength={128} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            <button className="security-settings-danger" type="submit">Disable 2FA</button>
          </form>
        )}
      </article>
    </div>
  );
}
