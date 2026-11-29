type PaystackInline = {
  resumeTransaction(accessCode: string): unknown;
};

declare global {
  interface Window {
    PaystackPop?: new () => PaystackInline;
  }
}

const PAYSTACK_INLINE_URL = "https://js.paystack.co/v2/inline.js";
let paystackScriptPromise: Promise<void> | null = null;

function loadPaystackInline(): Promise<void> {
  if (window.PaystackPop) return Promise.resolve();
  if (paystackScriptPromise) return paystackScriptPromise;

  paystackScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = PAYSTACK_INLINE_URL;
    script.async = true;
    script.dataset.paystackInline = "true";
    script.addEventListener("load", () => {
      if (window.PaystackPop) resolve();
      else reject(new Error("Paystack checkout failed to load."));
    }, { once: true });
    script.addEventListener("error", () => reject(new Error("Could not load Paystack checkout. Check your connection and retry.")), { once: true });
    document.head.appendChild(script);
  });
  paystackScriptPromise = paystackScriptPromise.catch((error: unknown) => {
    paystackScriptPromise = null;
    throw error;
  });
  return paystackScriptPromise;
}

export async function openPaystackInline(accessCode: string) {
  await loadPaystackInline();
  if (!window.PaystackPop) throw new Error("Paystack checkout is unavailable. Please retry.");
  new window.PaystackPop().resumeTransaction(accessCode);
}
