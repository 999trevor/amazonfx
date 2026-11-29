import { useEffect, useMemo, useState } from "react";
import { API_URL } from "../../lib/api";

type EconomicEvent = {
  title: string;
  country: string;
  date: string;
  impact: "Low" | "Medium" | "High" | "Holiday";
  forecast: string;
  previous: string;
  actual: string;
};

type CalendarResponse = {
  events: EconomicEvent[];
  error?: string;
};

const impactOptions = ["All impacts", "High", "Medium", "Low", "Holiday"] as const;

export function EconomicCalendar() {
  const [events, setEvents] = useState<EconomicEvent[]>([]);
  const [country, setCountry] = useState("All currencies");
  const [impact, setImpact] = useState<(typeof impactOptions)[number]>("All impacts");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadCalendar() {
      try {
        setLoading(true);
        setError("");
        const response = await fetch(`${API_URL}/api/markets/calendar`, { signal: controller.signal });
        const result = await response.json() as CalendarResponse;
        if (!response.ok) throw new Error(result.error ?? "Could not load the economic calendar.");
        if (!Array.isArray(result.events)) throw new Error("The economic calendar returned invalid data.");
        if (active) setEvents(result.events);
      } catch (calendarError) {
        if (active && !(calendarError instanceof DOMException && calendarError.name === "AbortError")) {
          setError(calendarError instanceof Error ? calendarError.message : "Could not load the economic calendar.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadCalendar();
    const refreshInterval = window.setInterval(() => setRefresh((current) => current + 1), 15 * 60 * 1000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(refreshInterval);
    };
  }, [refresh]);

  const countries = useMemo(
    () => [...new Set(events.map((event) => event.country))].sort((left, right) => left.localeCompare(right)),
    [events],
  );
  const upcomingEvents = events.filter((event) => {
    const eventTime = Date.parse(event.date);
    return eventTime >= Date.now()
      && (country === "All currencies" || event.country === country)
      && (impact === "All impacts" || event.impact === impact);
  });

  return (
    <section className="panel economic-calendar" aria-labelledby="economic-calendar-heading">
      <header className="economic-calendar-heading">
        <div>
          <div className="panel-title" id="economic-calendar-heading">Economic calendar</div>
          <div className="panel-subtitle">Upcoming scheduled events · times shown in your local timezone</div>
        </div>
        <div className="calendar-filters">
          <label>
            <span className="sr-only">Filter by currency</span>
            <select aria-label="Filter by currency" value={country} onChange={(event) => setCountry(event.target.value)}>
              <option>All currencies</option>
              {countries.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by impact</span>
            <select aria-label="Filter by impact" value={impact} onChange={(event) => setImpact(event.target.value as (typeof impactOptions)[number])}>
              {impactOptions.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
          <button type="button" onClick={() => setRefresh((current) => current + 1)} disabled={loading}>Refresh</button>
        </div>
      </header>

      {error ? (
        <div className="calendar-status" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setRefresh((current) => current + 1)} disabled={loading}>Retry</button>
        </div>
      ) : loading && events.length === 0 ? (
        <p className="calendar-status" role="status">Loading upcoming events…</p>
      ) : upcomingEvents.length === 0 ? (
        <p className="calendar-status" role="status">No upcoming events match these filters.</p>
      ) : (
        <div className="calendar-table-scroll">
          <table className="calendar-table">
            <thead>
              <tr><th scope="col">Local time</th><th scope="col">Currency</th><th scope="col">Event</th><th scope="col">Impact</th><th scope="col">Forecast</th><th scope="col">Previous</th><th scope="col">Actual</th></tr>
            </thead>
            <tbody>
              {upcomingEvents.map((event) => (
                <tr key={`${event.date}-${event.country}-${event.title}`}>
                  <td><time dateTime={event.date}>{new Date(event.date).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time></td>
                  <td>{event.country}</td>
                  <td>{event.title}</td>
                  <td><span className={`event-impact impact-${event.impact.toLowerCase()}`}>{event.impact}</span></td>
                  <td>{event.forecast || "—"}</td>
                  <td>{event.previous || "—"}</td>
                  <td>{event.actual || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="calendar-attribution">Calendar data provided by <a href="https://www.forexfactory.com/calendar" target="_blank" rel="noreferrer">Forex Factory</a> via Fair Economy. Event schedules and values may change; verify before relying on them.</p>
    </section>
  );
}
