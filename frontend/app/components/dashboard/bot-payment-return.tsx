import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { API_URL } from "../../lib/api";

type PaymentState = "checking" | "pending" | "completed" | "failed" | "error";

export function BotPaymentReturn() {
  const [searchParams] = useSearchParams();
  const reference = searchParams.get("reference") ?? "";
  const [state, setState] = useState<PaymentState>("checking");
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState("");
  const [downloadLabel, setDownloadLabel] = useState("Download bot");

  useEffect(() => {
    if (!/^afx-[a-f0-9]{32}$/.test(reference)) {
      setState("error");
      setMessage("The payment reference is missing or invalid.");
      return;
    }

    let active = true;
    let checking = false;
    let interval: number | undefined;
    async function verifyPayment() {
      if (checking) return;
      checking = true;
      try {
        const response = await fetch(`${API_URL}/api/bots/payments/${encodeURIComponent(reference)}/verify`, {
          credentials: "include",
        });
        const result = await response.json() as {
          payment?: {
            status: string;
            bot_name: string;
            bot_slug?: string;
            package_file_name?: string | null;
          };
          error?: string;
        };
        if (!response.ok) throw new Error(result.error ?? "Could not verify the payment.");
        if (!active || !result.payment) return;
        if (result.payment.status === "completed") {
          setState("completed");
          const packageType = result.payment.package_file_name?.toLowerCase().endsWith(".apk") ? "APK" : "package";
          setMessage(`Payment confirmed. Your ${result.payment.bot_name} ${packageType} is available for one month.`);
          if (result.payment.bot_slug) {
            setDownloadUrl(`${API_URL}/api/bots/${encodeURIComponent(result.payment.bot_slug)}/download`);
            setDownloadLabel(result.payment.package_file_name?.toLowerCase().endsWith(".apk") ? "Download APK" : "Download package");
          }
          if (interval !== undefined) window.clearInterval(interval);
        } else if (result.payment.status === "failed") {
          setState("failed");
          setMessage("The payment was not completed. You can return to the bot collection and try again.");
          if (interval !== undefined) window.clearInterval(interval);
        } else {
          setState("pending");
          setMessage("We’re waiting for Paystack to confirm the payment.");
        }
      } catch (verificationError) {
        if (!active) return;
        setState("error");
        setMessage(verificationError instanceof Error ? verificationError.message : "Could not verify the payment.");
      } finally {
        checking = false;
      }
    }

    void verifyPayment();
    interval = window.setInterval(() => {
      if (active) void verifyPayment();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [reference, retry]);

  return (
    <main className="payment-return-page">
      <section className="payment-return-card" aria-live="polite">
        <span className="eyebrow dark-eyebrow">AMAZONFX BOT CHECKOUT</span>
        <h1>{state === "completed" ? "Bot access is ready" : state === "failed" ? "Payment not completed" : state === "error" ? "We couldn’t verify payment" : "Confirming your payment"}</h1>
        <p>{message || "Checking the payment provider securely…"}</p>
        {state === "pending" && <button type="button" className="primary-button" onClick={() => {
          setState("checking");
          setRetry((current) => current + 1);
        }}>Check again</button>}
        {(state === "completed" || state === "failed" || state === "error") && (
          <div className="payment-return-actions">
            {state === "completed" && downloadUrl && <a className="primary-button" href={downloadUrl}>{downloadLabel}</a>}
            <Link className="primary-button" to="/dashboard?tab=Bots">Open bot collection</Link>
          </div>
        )}
      </section>
    </main>
  );
}
