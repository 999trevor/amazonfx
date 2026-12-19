import { useEffect, useRef } from "react";

type GoogleCredentialResponse = { credential?: string };
type GoogleButtonOptions = {
  theme: "outline";
  size: "medium";
  text: "continue_with";
  shape: "rectangular";
  logo_alignment: "left";
  width: number;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
            auto_select: boolean;
            cancel_on_tap_outside: boolean;
          }) => void;
          renderButton: (parent: HTMLElement, options: GoogleButtonOptions) => void;
        };
      };
    };
  }
}

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? "";
const googleScriptUrl = "https://accounts.google.com/gsi/client";

export function GoogleSignInButton({
  disabled,
  onCredential,
  onLoadError,
}: {
  disabled: boolean;
  onCredential: (credential: string) => void;
  onLoadError: (message: string) => void;
}) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  const onLoadErrorRef = useRef(onLoadError);

  useEffect(() => {
    onCredentialRef.current = onCredential;
    onLoadErrorRef.current = onLoadError;
  }, [onCredential, onLoadError]);

  useEffect(() => {
    if (!googleClientId || disabled) return;

    let cancelled = false;
    const initialize = () => {
      if (cancelled || !window.google?.accounts.id || !buttonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (response) => {
          if (response.credential) onCredentialRef.current(response.credential);
        },
        auto_select: false,
        cancel_on_tap_outside: true,
      });
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: "outline",
        size: "medium",
        text: "continue_with",
        shape: "rectangular",
        logo_alignment: "left",
        width: Math.min(320, Math.max(220, buttonRef.current.clientWidth - 24)),
      });
    };
    const handleLoadError = () => onLoadErrorRef.current("Google sign-in could not be loaded. Please try again.");
    let script = document.querySelector<HTMLScriptElement>(`script[src="${googleScriptUrl}"]`);

    if (window.google?.accounts.id) {
      initialize();
    } else {
      if (!script) {
        script = document.createElement("script");
        script.src = googleScriptUrl;
        script.async = true;
        script.defer = true;
      }
      script.addEventListener("load", initialize);
      script.addEventListener("error", handleLoadError);
      if (!script.isConnected) document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      script?.removeEventListener("load", initialize);
      script?.removeEventListener("error", handleLoadError);
      buttonRef.current?.replaceChildren();
    };
  }, [disabled]);

  if (!googleClientId) {
    return (
      <div className="auth-google-unavailable">
        <button type="button" className="auth-google-button" disabled>
          <GoogleMark />
          Continue with Google
        </button>
        <small>Google sign-in needs to be configured by the site administrator.</small>
      </div>
    );
  }

  return <div className={`auth-google-button-wrap${disabled ? " is-disabled" : ""}`} ref={buttonRef} />;
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" width="18" height="18">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" transform="translate(0 4)" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.47-4.71 7.16l7.27 5.64c4.25-3.92 6.7-9.71 6.7-17.27Z" />
      <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z" transform="translate(0 4)" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.27-5.64c-2.02 1.35-4.6 2.15-8.63 2.15-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" transform="translate(0 -4)" />
    </svg>
  );
}
