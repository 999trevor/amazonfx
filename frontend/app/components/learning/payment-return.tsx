import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";

type PaymentState = "checking" | "pending" | "completed" | "failed" | "error";

export function PaymentReturn() {
  const [searchParams] = useSearchParams();
  const reference = searchParams.get("reference") ?? "";
  const [state, setState] = useState<PaymentState>("checking");
  const [message, setMessage] = useState("");
  const [retryKey, setRetryKey] = useState(0);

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
        const response = await fetch(`${API_URL}/api/payments/${encodeURIComponent(reference)}/verify`, {
          credentials: "include",
          headers: getAuthHeaders(),
        });
        const result = await response.json() as { payment?: { status: string }; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not verify the payment.");
        if (!active || !result.payment) return;
        if (result.payment.status === "completed") {
          setState("completed");
          setMessage("Payment confirmed. Your course is now available in My Learning.");
          if (interval !== undefined) window.clearInterval(interval);
        } else if (result.payment.status === "failed" || result.payment.status === "cancelled") {
          setState("failed");
          setMessage("The payment was not completed. You can return to the course catalog and try again.");
          if (interval !== undefined) window.clearInterval(interval);
        } else {
          setState("pending");
          setMessage("We’re waiting for the payment provider to confirm your payment.");
        }
      } catch (verificationError) {
        if (!active) return;
        setState("error");
        setMessage(verificationError instanceof Error ? verificationError.message : "Could not verify the payment.");
        if (interval !== undefined) window.clearInterval(interval);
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
  }, [reference, retryKey]);

  return (
    <main className="payment-return-page">
      <section className="payment-return-card" aria-live="polite">
        <span className="eyebrow dark-eyebrow">AMAZONFX COURSE CHECKOUT</span>
        <h1>{state === "completed" ? "You’re enrolled" : state === "failed" ? "Payment not completed" : state === "error" ? "We couldn’t verify payment" : "Confirming your payment"}</h1>
        <p>{message || "Checking the payment provider securely…"}</p>
        {(state === "pending" || state === "error") && <button type="button" className="primary-button" onClick={() => {
          setState("checking");
          setRetryKey((current) => current + 1);
        }}>Check again</button>}
        {(state === "completed" || state === "failed" || state === "error") && (
          <div className="payment-return-actions">
            <Link className="primary-button" to="/learning">Go to My Learning</Link>
            <Link className="secondary-button" to="/dashboard?tab=Courses">Back to courses</Link>
          </div>
        )}
      </section>
    </main>
  );
}
