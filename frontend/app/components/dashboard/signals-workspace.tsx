import { useEffect, useState, type FormEvent } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

type SignalStatus = "active" | "tp_hit" | "sl_hit" | "closed" | "cancelled";
type SignalFilter = "all" | "active" | "closed";
type SignalDirection = "BUY" | "SELL";

type TradeSignal = {
  id: number | string;
  symbol: string;
  direction: SignalDirection;
  entry_price: number | string;
  stop_loss: number | string;
  take_profit: number | string;
  timeframe: string;
  analysis: string;
  status: SignalStatus;
  created_at: string;
  updated_at: string;
  publisher_name: string;
};

type SignalForm = {
  symbol: string;
  direction: SignalDirection;
  entry_price: string;
  stop_loss: string;
  take_profit: string;
  timeframe: string;
  analysis: string;
};

const initialForm: SignalForm = {
  symbol: "",
  direction: "BUY",
  entry_price: "",
  stop_loss: "",
  take_profit: "",
  timeframe: "15m",
  analysis: "",
};

const statusLabels: Record<SignalStatus, string> = {
  active: "Active",
  tp_hit: "Take profit hit",
  sl_hit: "Stop loss hit",
  closed: "Closed",
  cancelled: "Cancelled",
};

function formatSignalPrice(symbol: string, value: number | string) {
  const digits = symbol === "XAU/USD" ? 2 : symbol === "USD/JPY" ? 3 : 5;
  return Number(value).toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatSignalTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function SignalsWorkspace({ isAdmin }: { isAdmin: boolean }) {
  const [signals, setSignals] = useState<TradeSignal[]>([]);
  const [form, setForm] = useState<SignalForm>(initialForm);
  const [editingSignalId, setEditingSignalId] = useState<TradeSignal["id"] | null>(null);
  const [filter, setFilter] = useState<SignalFilter>("all");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [updatingSignalId, setUpdatingSignalId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadSignals() {
      try {
        const response = await fetch(`${API_URL}/api/signals`, {
          credentials: "include",
          signal: controller.signal,
        });
        const result = await response.json() as { signals?: TradeSignal[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not load signals.");
        if (!Array.isArray(result.signals)) throw new Error("The signal feed returned invalid data.");
        if (active) {
          setSignals(result.signals);
          setError("");
        }
      } catch (loadError) {
        if (active && !(loadError instanceof DOMException && loadError.name === "AbortError")) {
          setError(loadError instanceof Error ? loadError.message : "Could not load signals.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadSignals();
    const refreshInterval = window.setInterval(() => setRefreshKey((current) => current + 1), 30_000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(refreshInterval);
    };
  }, [refreshKey]);

  async function publishSignal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const response = await fetch(
        `${API_URL}/api/signals${editingSignalId === null ? "" : `/${encodeURIComponent(String(editingSignalId))}`}`,
        {
          method: editingSignalId === null ? "POST" : "PATCH",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            ...form,
            symbol: form.symbol.trim().toUpperCase(),
            entry_price: Number(form.entry_price),
            stop_loss: Number(form.stop_loss),
            take_profit: Number(form.take_profit),
          }),
        },
      );
      const result = await response.json() as { signal?: TradeSignal; error?: string };
      if (!response.ok || !result.signal) {
        throw new Error(result.error ?? (editingSignalId === null ? "Could not publish the signal." : "Could not update the signal."));
      }
      if (editingSignalId === null) {
        setSignals((current) => [result.signal!, ...current]);
      } else {
        setSignals((current) => current.map((signal) => String(signal.id) === String(editingSignalId) ? result.signal! : signal));
      }
      setForm(initialForm);
      setEditingSignalId(null);
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "Could not publish the signal.");
    } finally {
      setSubmitting(false);
    }
  }

  async function updateSignalStatus(signalId: TradeSignal["id"], status: SignalStatus) {
    setError("");
    setUpdatingSignalId(String(signalId));
    try {
      const response = await fetch(`${API_URL}/api/signals/${encodeURIComponent(String(signalId))}/status`, {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = await response.json() as { signal?: TradeSignal; error?: string };
      if (!response.ok || !result.signal) throw new Error(result.error ?? "Could not update the signal.");
      setSignals((current) => current.map((signal) => signal.id === signalId ? result.signal! : signal));
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Could not update the signal.");
    } finally {
      setUpdatingSignalId(null);
    }
  }

  function editSignal(signal: TradeSignal) {
    setEditingSignalId(signal.id);
    setForm({
      symbol: signal.symbol,
      direction: signal.direction,
      entry_price: String(signal.entry_price),
      stop_loss: String(signal.stop_loss),
      take_profit: String(signal.take_profit),
      timeframe: signal.timeframe,
      analysis: signal.analysis,
    });
    document.getElementById("publish-signal-heading")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function cancelEdit() {
    setEditingSignalId(null);
    setForm(initialForm);
  }

  const activeCount = signals.filter((signal) => signal.status === "active").length;
  const finishedCount = signals.length - activeCount;
  const visibleSignals = signals.filter((signal) => {
    if (filter === "active") return signal.status === "active";
    if (filter === "closed") return signal.status !== "active";
    return true;
  });

  return (
    <section className="signals-workspace">
      <header className="signals-page-heading">
        <span className="eyebrow dark-eyebrow">AMAZONFX COMMUNITY</span>
        <h1>Signal center</h1>
        <p>Trade ideas from the AmazonFX team, with clear entry, risk, target, and status information.</p>
        <div className="signal-summary" aria-label="Signal overview">
          <div><span>Published ideas</span><strong>{signals.length}</strong></div>
          <div><span>Active now</span><strong>{activeCount}</strong></div>
          <div><span>Completed / closed</span><strong>{finishedCount}</strong></div>
        </div>
      </header>

      {isAdmin && (
        <section className="panel signal-publisher" aria-labelledby="publish-signal-heading">
          <div className="signal-publisher-heading">
            <div>
              <span className="signal-admin-label">ADMIN CONTROL</span>
              <div className="panel-title" id="publish-signal-heading">{editingSignalId === null ? "Publish a live signal" : "Edit published signal"}</div>
              <p className="panel-subtitle">{editingSignalId === null ? "Your signal will be visible to members as soon as you publish it." : "Changes will immediately appear in the member feed."}</p>
            </div>
            {editingSignalId !== null && <button className="signal-cancel-edit" type="button" onClick={cancelEdit}>Cancel edit</button>}
          </div>
          <form onSubmit={(event) => void publishSignal(event)} className="signal-publisher-form">
            <label>Pair or instrument<input required maxLength={31} value={form.symbol} placeholder="EUR/USD or EURUSD" aria-describedby="signal-symbol-hint" onChange={(event) => setForm((current) => ({ ...current, symbol: event.target.value }))} /><span id="signal-symbol-hint" className="signal-field-hint">Use BASE/QUOTE format, for example EUR/USD. Six-letter pairs like EURUSD are accepted too.</span></label>
            <label>Direction<select value={form.direction} onChange={(event) => setForm((current) => ({ ...current, direction: event.target.value as SignalDirection }))}><option value="BUY">BUY · long setup</option><option value="SELL">SELL · short setup</option></select></label>
            <label>Timeframe<select value={form.timeframe} onChange={(event) => setForm((current) => ({ ...current, timeframe: event.target.value }))}><option value="1m">1 minute</option><option value="5m">5 minutes</option><option value="15m">15 minutes</option><option value="1h">1 hour</option><option value="4h">4 hours</option><option value="1d">1 day</option></select></label>
            <label>Entry price<input required type="number" min="0" step="any" value={form.entry_price} onChange={(event) => setForm((current) => ({ ...current, entry_price: event.target.value }))} /></label>
            <label>Stop loss<input required type="number" min="0" step="any" value={form.stop_loss} onChange={(event) => setForm((current) => ({ ...current, stop_loss: event.target.value }))} /></label>
            <label>Take-profit target<input required type="number" min="0" step="any" value={form.take_profit} onChange={(event) => setForm((current) => ({ ...current, take_profit: event.target.value }))} /></label>
            <label className="signal-analysis-field">Notes / analysis<textarea maxLength={2000} rows={3} value={form.analysis} onChange={(event) => setForm((current) => ({ ...current, analysis: event.target.value }))} placeholder="Share the context and conditions for this idea." /></label>
            <button type="submit" className="primary-button signal-publish-button" disabled={submitting}>{submitting ? (editingSignalId === null ? "Publishing…" : "Saving…") : (editingSignalId === null ? "Publish signal" : "Save changes")}</button>
          </form>
          <p className="signal-validation-hint">BUY: stop loss below entry and take profit above. SELL: reverse the levels. Signals are not sent until you publish them.</p>
        </section>
      )}

      {error && <div className="signal-error" role="alert">{error}<button type="button" onClick={() => setRefreshKey((current) => current + 1)}>Retry feed</button></div>}

      <div className="signals-feed-heading">
        <div><h2>Signal feed</h2><p>Updates automatically every 30 seconds.</p></div>
        <div className="signal-filters" role="group" aria-label="Filter signals">
          {(["all", "active", "closed"] as const).map((value) => (
            <button key={value} type="button" className={filter === value ? "selected" : ""} aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {value === "all" ? "All" : value === "active" ? "Active" : "Past"}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="signal-empty" role="status">Loading signals…</p>
      ) : visibleSignals.length === 0 ? (
        <p className="signal-empty" role="status">
          {signals.length === 0
            ? (isAdmin ? "No signals yet. Use the form above to publish the first one." : "No live signals have been published yet.")
            : `There are no ${filter === "active" ? "active" : "past"} signals to show.`}
        </p>
      ) : (
        <div className="signals-list">
          {visibleSignals.map((signal) => (
            <article className="panel signal-card" key={signal.id}>
              <header className="signal-card-heading">
                <div className="signal-pair-direction">
                  <strong>{signal.symbol}</strong>
                  <span className={`signal-direction signal-${signal.direction.toLowerCase()}`}>{signal.direction}</span>
                  <span className="signal-timeframe">{signal.timeframe} timeframe</span>
                </div>
                <span className={`signal-status status-${signal.status}`}>{statusLabels[signal.status]}</span>
              </header>
              {signal.status === "active" && <div className="signal-active-note"><span />This idea is currently marked active</div>}
              <dl className="signal-levels">
                <div><dt>Entry price</dt><dd>{formatSignalPrice(signal.symbol, signal.entry_price)}</dd></div>
                <div className="signal-stop-level"><dt>Stop loss</dt><dd>{formatSignalPrice(signal.symbol, signal.stop_loss)}</dd></div>
                <div className="signal-target-level"><dt>Take-profit target</dt><dd>{formatSignalPrice(signal.symbol, signal.take_profit)}</dd></div>
              </dl>
              {signal.analysis && <p className="signal-analysis">{signal.analysis}</p>}
              <footer className="signal-card-footer">
                <span>By {signal.publisher_name} · {formatSignalTime(signal.created_at)}</span>
                {isAdmin && (
                  <div className="signal-admin-actions">
                    <button className="signal-edit-button" type="button" onClick={() => editSignal(signal)}>Edit signal</button>
                    <label className="signal-status-control">
                      <span>Status</span>
                      <select aria-label={`Update status for ${signal.symbol} signal`} value={signal.status} disabled={updatingSignalId === String(signal.id)} onChange={(event) => void updateSignalStatus(signal.id, event.target.value as SignalStatus)}>
                        {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </label>
                  </div>
                )}
              </footer>
            </article>
          ))}
        </div>
      )}

      <p className="signal-risk-notice">
        Educational content only, not personalized investment advice or a recommendation to trade. Forex trading carries substantial risk and losses may exceed expectations. Verify prices and assess your own risk before acting; a signal may be outdated by the time you see it.
      </p>
    </section>
  );
}
