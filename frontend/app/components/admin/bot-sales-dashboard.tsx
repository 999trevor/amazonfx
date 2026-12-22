import { useCallback, useEffect, useState } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

type CurrencyTotal = {
  currency: string;
  completed_payments: number | string;
  gross_revenue: number | string;
  revenue_last_30_days: number | string;
};

type ProductSales = {
  id: number;
  name: string;
  currency: string;
  completed_payments: number | string;
  gross_revenue: number | string;
  active_subscriptions: number | string;
};

type RecentPayment = {
  id: number;
  amount: number | string;
  currency: string;
  provider_reference: string;
  status: "pending" | "completed" | "failed";
  created_at: string;
  completed_at: string | null;
  bot_name: string;
  customer_name: string;
  customer_email: string;
};

type SalesData = {
  revenue: CurrencyTotal[];
  payment_statuses: Array<{ status: string; payment_count: number | string }>;
  subscriptions: { active: number; expiring_soon: number };
  products: ProductSales[];
  recent_payments: RecentPayment[];
};

function formatAmount(amount: number | string, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
  }).format(Number(amount));
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function BotSalesDashboard() {
  const [data, setData] = useState<SalesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSales = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/admin/bots/sales`, {
        credentials: "include",
        signal,
      });
      const result = await response.json() as SalesData & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not load bot sales.");
      setData(result);
    } catch (loadError) {
      if (!(loadError instanceof DOMException && loadError.name === "AbortError")) {
        setError(loadError instanceof Error ? loadError.message : "Could not load bot sales.");
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadSales(controller.signal);
    return () => controller.abort();
  }, [loadSales]);

  const completedCount = data?.revenue.reduce(
    (total, item) => total + Number(item.completed_payments),
    0,
  ) ?? 0;
  const statuses = Object.fromEntries(
    (data?.payment_statuses ?? []).map(({ status, payment_count }) => [status, Number(payment_count)]),
  );
  const currencyTotals = (field: "gross_revenue" | "revenue_last_30_days") => {
    const values = (data?.revenue ?? []).map((item) => formatAmount(item[field], item.currency));
    return values.length ? values.join(" · ") : "—";
  };

  return (
    <section className="bot-sales">
      <header className="bots-admin-heading">
        <div>
          <span className="eyebrow dark-eyebrow">BOT STOREFRONT</span>
          <h1>Sales dashboard</h1>
          <p>Track confirmed bot payments, subscription access, and recent customer transactions.</p>
        </div>
        <button className="sign-in-button bot-sales-refresh" type="button" onClick={() => void loadSales()} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </header>

      <div className="bots-admin-notice">
        Revenue includes completed payments only. Each successful charge grants one month of access; the payment history does not distinguish an initial purchase from a renewal.
      </div>

      {error && (
        <div className="admin-data-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void loadSales()} disabled={loading}>Retry</button>
        </div>
      )}

      <div className="bot-sales-metrics" aria-live="polite">
        <article><span>COMPLETED PAYMENTS</span><strong>{loading && !data ? "—" : completedCount}</strong><small>Successful charges recorded</small></article>
        <article><span>GROSS REVENUE</span><strong>{loading && !data ? "—" : currencyTotals("gross_revenue")}</strong><small>All-time, grouped by currency</small></article>
        <article><span>LAST 30 DAYS</span><strong>{loading && !data ? "—" : currencyTotals("revenue_last_30_days")}</strong><small>Completed payments only</small></article>
        <article><span>ACTIVE SUBSCRIPTIONS</span><strong>{loading && !data ? "—" : data?.subscriptions.active ?? 0}</strong><small>{data?.subscriptions.expiring_soon ?? 0} ending within 7 days</small></article>
      </div>

      {data && (
        <>
          <section className="bot-sales-panel">
            <div className="bot-sales-panel-heading">
              <div><h2>Sales by bot</h2><p>Completed payment totals and current active access.</p></div>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table bot-sales-table">
                <thead><tr><th>BOT</th><th>COMPLETED PAYMENTS</th><th>GROSS REVENUE</th><th>ACTIVE SUBSCRIPTIONS</th></tr></thead>
                <tbody>
                  {data.products.map((product) => (
                    <tr key={product.id}>
                      <td><strong>{product.name}</strong></td>
                      <td>{Number(product.completed_payments)}</td>
                      <td>{formatAmount(product.gross_revenue, product.currency)}</td>
                      <td>{Number(product.active_subscriptions)}</td>
                    </tr>
                  ))}
                  {!data.products.length && <tr><td colSpan={4}>No bot products found yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bot-sales-panel">
            <div className="bot-sales-panel-heading">
              <div><h2>Recent payments</h2><p>Latest 50 bot checkout attempts. Only completed charges count as revenue.</p></div>
              <div className="bot-sales-statuses" aria-label="Payment totals by status">
                <span className="completed">Completed {statuses.completed ?? 0}</span>
                <span className="pending">Pending {statuses.pending ?? 0}</span>
                <span className="failed">Failed {statuses.failed ?? 0}</span>
              </div>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table bot-sales-table recent">
                <thead><tr><th>CUSTOMER</th><th>BOT</th><th>AMOUNT</th><th>STATUS</th><th>CREATED</th><th>COMPLETED</th></tr></thead>
                <tbody>
                  {data.recent_payments.map((payment) => (
                    <tr key={payment.id}>
                      <td><strong>{payment.customer_name}</strong><small>{payment.customer_email}</small></td>
                      <td>{payment.bot_name}</td>
                      <td>{formatAmount(payment.amount, payment.currency)}</td>
                      <td><span className={`bot-sales-status ${payment.status}`}>{payment.status}</span></td>
                      <td>{formatDate(payment.created_at)}</td>
                      <td>{formatDate(payment.completed_at)}</td>
                    </tr>
                  ))}
                  {!data.recent_payments.length && <tr><td colSpan={6}>No bot payments recorded yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </section>
  );
}
