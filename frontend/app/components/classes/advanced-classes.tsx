import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";
import { ClassResourcesViewer } from "./class-resources-viewer";
import { Icon } from "../ui/icon";

interface Class {
  id: number;
  title: string;
  description: string;
  starts_at: string;
  duration_minutes: number;
  status: "scheduled" | "cancelled" | "completed" | "in_progress";
  instructor_name?: string;
  instructor_id?: number;
  max_capacity?: number;
  enrolled_count?: number;
  resource_count?: number;
  livestream_count?: number;
  difficulty_level?: "beginner" | "intermediate" | "advanced" | "professional";
}

type ClassCategory = "all" | "forex" | "gold" | "smc" | "technical";
type MyClassesTab = "upcoming" | "live" | "completed";

const categories: { id: ClassCategory; label: string }[] = [
  { id: "all", label: "All classes" },
  { id: "forex", label: "Forex" },
  { id: "gold", label: "Gold Trading" },
  { id: "smc", label: "SMC" },
  { id: "technical", label: "Technical Analysis" },
];

const categoryTerms: Record<Exclude<ClassCategory, "all">, RegExp> = {
  forex: /\bforex\b|\bfx\b|currency|foreign exchange/i,
  gold: /\bgold\b|\bxau(?:usd)?\b/i,
  smc: /\bsmc\b|smart money|liquidity|order block|break of structure|market structure/i,
  technical: /technical analysis|chart pattern|indicator|support and resistance|candlestick/i,
};

function classMatchesCategory(classItem: Class, category: ClassCategory) {
  if (category === "all") return true;
  return categoryTerms[category].test(`${classItem.title} ${classItem.description}`);
}

function formatClassDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatClassTime(value: string) {
  return new Date(value).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function classTopic(classItem: Class): Exclude<ClassCategory, "all"> | "technical" {
  for (const category of ["forex", "gold", "smc", "technical"] as const) {
    if (classMatchesCategory(classItem, category)) return category;
  }
  return "technical";
}

function ClassArtwork({ classItem }: { classItem: Class }) {
  const topic = classTopic(classItem);
  return (
    <div
      className={`academy-class-artwork academy-class-artwork--${topic}`}
      role="img"
      aria-label={`Decorative chart artwork for ${classItem.title}`}
    >
      <div className="academy-class-artwork-label">AMAZONFX · LIVE LEARNING</div>
      <svg viewBox="0 0 360 145" aria-hidden="true">
        <path className="academy-chart-grid" d="M0 36H360M0 72H360M0 108H360" />
        <path className="academy-chart-line" d="m8 112 37-24 28 9 37-48 30 23 35-12 30 22 33-46 28 18 42-39 44 14" />
        <path className="academy-chart-glow" d="m8 112 37-24 28 9 37-48 30 23 35-12 30 22 33-46 28 18 42-39 44 14" />
      </svg>
      <span className="academy-artwork-topic">{categories.find(({ id }) => id === topic)?.label}</span>
    </div>
  );
}

function ClassCard({
  classItem,
  isEnrolled,
  busy,
  onPrimaryAction,
  onViewDetails,
}: {
  classItem: Class;
  isEnrolled: boolean;
  busy: boolean;
  onPrimaryAction: () => void;
  onViewDetails: () => void;
}) {
  const startsAt = new Date(classItem.starts_at);
  const isUpcoming = classItem.status === "scheduled" && startsAt > new Date();
  const isLive = classItem.status === "in_progress";
  const primaryLabel = busy
    ? "Updating…"
    : isLive && isEnrolled
      ? "Join class"
      : isUpcoming
        ? isEnrolled ? "Registered" : "Register"
        : "View class";

  return (
    <article className="academy-class-card">
      <ClassArtwork classItem={classItem} />
      <div className="academy-class-card-content">
        <div className="academy-class-card-status">
          <span className={`academy-status-dot academy-status-dot--${isLive ? "live" : classItem.status}`} />
          {isLive ? "Live now" : classItem.status === "completed" ? "Completed" : classItem.status === "cancelled" ? "Cancelled" : "Upcoming"}
        </div>
        <h3>{classItem.title}</h3>
        <p className="academy-class-description">{classItem.description}</p>
        <div className="academy-class-meta">
          <span><Icon name="users" size={15} />{classItem.instructor_name || "Instructor to be announced"}</span>
          <span><Icon name="clock" size={15} />{formatClassDate(classItem.starts_at)} · {formatClassTime(classItem.starts_at)}</span>
        </div>
        {(classItem.resource_count || classItem.livestream_count) ? (
          <div className="academy-class-availability" aria-label="Class content">
            {Boolean(classItem.resource_count) && <span>{classItem.resource_count} {classItem.resource_count === 1 ? "resource" : "resources"}</span>}
            {Boolean(classItem.livestream_count) && <span>{classItem.livestream_count} {classItem.livestream_count === 1 ? "livestream" : "livestreams"}</span>}
          </div>
        ) : null}
        <div className="academy-class-card-actions">
          <button
            type="button"
            className="academy-class-primary"
            onClick={onPrimaryAction}
            disabled={busy || classItem.status === "cancelled"}
          >
            {primaryLabel}
            {isLive && isEnrolled && <Icon name="arrow" size={15} />}
          </button>
          <button type="button" className="academy-class-details" onClick={onViewDetails} aria-label={`View details for ${classItem.title}`}>
            <Icon name="arrow" size={16} />
          </button>
        </div>
      </div>
    </article>
  );
}

export function AdvancedClasses() {
  const [classes, setClasses] = useState<Class[]>([]);
  const [myClasses, setMyClasses] = useState<Class[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionClassId, setActionClassId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [category, setCategory] = useState<ClassCategory>("all");
  const [myClassesTab, setMyClassesTab] = useState<MyClassesTab>("upcoming");
  const [selectedClass, setSelectedClass] = useState<Class | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [rating, setRating] = useState(5);
  const [ratingFeedback, setRatingFeedback] = useState("");
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingMessage, setRatingMessage] = useState("");

  const enrolledIds = useMemo(() => new Set(myClasses.map(({ id }) => id)), [myClasses]);
  const visibleClasses = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    return classes.filter((classItem) => (
      classMatchesCategory(classItem, category)
      && (!search || `${classItem.title} ${classItem.description} ${classItem.instructor_name ?? ""}`.toLowerCase().includes(search))
    ));
  }, [classes, category, searchTerm]);
  const myClassesByTab = useMemo(() => {
    const now = Date.now();
    return myClasses.filter((classItem) => {
      if (myClassesTab === "live") return classItem.status === "in_progress";
      if (myClassesTab === "completed") return classItem.status === "completed";
      return classItem.status === "scheduled" && new Date(classItem.starts_at).getTime() > now;
    });
  }, [myClasses, myClassesTab]);

  const fetchClasses = useCallback(async (showLoading = false) => {
    setError("");
    if (showLoading) setLoading(true);
    try {
      const [classesResponse, enrollmentResponse] = await Promise.all([
        fetch(`${API_URL}/api/classes`, { credentials: "include", headers: getAuthHeaders() }),
        fetch(`${API_URL}/api/classes/user/enrolled`, { credentials: "include", headers: getAuthHeaders() }),
      ]);
      const classesData = await classesResponse.json() as { classes?: Class[]; error?: string };
      if (!classesResponse.ok) throw new Error(classesData.error ?? "Could not load available classes.");
      const enrollmentData = await enrollmentResponse.json() as { classes?: Class[]; error?: string };
      if (!enrollmentResponse.ok) throw new Error(enrollmentData.error ?? "Could not load your class enrollments.");
      setClasses(classesData.classes ?? []);
      setMyClasses(enrollmentData.classes ?? []);
    } catch (requestError) {
      console.error("Failed to fetch classes:", requestError);
      setError(requestError instanceof Error ? requestError.message : "Could not load classes.");
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchClasses(true);
    const interval = window.setInterval(() => void fetchClasses(), 30_000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void fetchClasses();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchClasses]);

  const openClassDetails = (classItem: Class) => {
    setSelectedClass(classItem);
    setShowDetails(true);
    setRatingMessage("");
  };

  const handleEnroll = async (classItem: Class) => {
    if (actionClassId !== null) return;
    const isEnrolled = enrolledIds.has(classItem.id);
    setActionClassId(classItem.id);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/classes/${classItem.id}${isEnrolled ? "/unenroll" : "/enroll"}`, {
        method: isEnrolled ? "DELETE" : "POST",
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? `Could not ${isEnrolled ? "leave" : "join"} this class.`);
      setMyClasses((current) => isEnrolled
        ? current.filter(({ id }) => id !== classItem.id)
        : [...current, { ...classItem }]);
      setClasses((current) => current.map((item) => item.id === classItem.id
        ? { ...item, enrolled_count: Math.max(0, (item.enrolled_count ?? 0) + (isEnrolled ? -1 : 1)) }
        : item));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not update your class enrollment.");
    } finally {
      setActionClassId(null);
    }
  };

  const submitRating = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedClass || ratingBusy) return;
    setRatingBusy(true);
    setRatingMessage("");
    try {
      const response = await fetch(`${API_URL}/api/classes/${selectedClass.id}/rate`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ rating, feedback: ratingFeedback.trim() || undefined }),
      });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not submit your class rating.");
      setRatingMessage(result.message ?? "Your rating was saved.");
    } catch (requestError) {
      setRatingMessage(requestError instanceof Error ? requestError.message : "Could not submit your class rating.");
    } finally {
      setRatingBusy(false);
    }
  };

  const handlePrimaryAction = (classItem: Class) => {
    const isEnrolled = enrolledIds.has(classItem.id);
    if (classItem.status === "scheduled" && new Date(classItem.starts_at) > new Date() && !isEnrolled) {
      void handleEnroll(classItem);
      return;
    }
    openClassDetails(classItem);
  };

  return (
    <section className="academy-classes">
      <header className="academy-classes-hero">
        <div className="academy-classes-hero-copy">
          <span className="academy-classes-eyebrow">AMAZONFX · LIVE LEARNING</span>
          <h1>AmazonFX Classes</h1>
          <p>Learn live with expert traders.</p>
          <a className="academy-classes-hero-link" href="#academy-class-catalog">
            Explore classes <Icon name="arrow" size={16} />
          </a>
        </div>
        <div className="academy-classes-hero-art" aria-hidden="true">
          <span className="academy-hero-orbit academy-hero-orbit-one" />
          <span className="academy-hero-orbit academy-hero-orbit-two" />
          <svg viewBox="0 0 300 180">
            <path d="M8 142 47 113l30 17 42-65 33 33 37-19 35 24 35-67 34 8" />
          </svg>
          <span className="academy-hero-caption">Learn · Practice · Improve</span>
        </div>
      </header>

      <section className="academy-my-classes" aria-labelledby="academy-my-classes-title">
        <div className="academy-section-heading">
          <div>
            <span className="academy-classes-eyebrow">YOUR SCHEDULE</span>
            <h2 id="academy-my-classes-title">My Classes</h2>
          </div>
          <div className="academy-class-tabs" role="tablist" aria-label="My classes">
            {(["upcoming", "live", "completed"] as const).map((tab) => (
              <button
                type="button"
                role="tab"
                aria-selected={myClassesTab === tab}
                className={myClassesTab === tab ? "active" : ""}
                key={tab}
                onClick={() => setMyClassesTab(tab)}
              >
                {tab === "live" && <span className="academy-status-dot academy-status-dot--live" />}
                {tab === "upcoming" ? "Upcoming" : tab === "live" ? "Live" : "Completed"}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <div className="academy-classes-empty">Loading your classes…</div>
        ) : myClassesByTab.length ? (
          <div className="academy-classes-grid academy-classes-grid--mine">
            {myClassesByTab.map((classItem) => (
              <ClassCard
                key={classItem.id}
                classItem={classItem}
                isEnrolled
                busy={actionClassId === classItem.id}
                onPrimaryAction={() => handlePrimaryAction(classItem)}
                onViewDetails={() => openClassDetails(classItem)}
              />
            ))}
          </div>
        ) : (
          <div className="academy-classes-empty">
            {myClassesTab === "upcoming"
              ? "Your registered classes will appear here."
              : myClassesTab === "live"
                ? "You don’t have a live class right now."
                : "Completed classes will appear here."}
          </div>
        )}
      </section>

      <section className="academy-class-catalog" id="academy-class-catalog" aria-labelledby="academy-class-catalog-title">
        <div className="academy-section-heading academy-catalog-heading">
          <div>
            <span className="academy-classes-eyebrow">LEARN WITH EXPERTS</span>
            <h2 id="academy-class-catalog-title">Explore classes</h2>
          </div>
          <label className="academy-class-search">
            <Icon name="search" size={17} />
            <input
              type="search"
              aria-label="Search classes"
              placeholder="Search classes"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </label>
        </div>

        <div className="academy-class-categories" aria-label="Class categories">
          {categories.map((item) => (
            <button
              type="button"
              className={category === item.id ? "active" : ""}
              aria-pressed={category === item.id}
              key={item.id}
              onClick={() => setCategory(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="class-action-error academy-classes-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => void fetchClasses()} disabled={loading}>
              {loading ? "Refreshing…" : "Try again"}
            </button>
          </div>
        )}

        {loading ? (
          <div className="academy-classes-empty">Loading classes…</div>
        ) : visibleClasses.length ? (
          <div className="academy-classes-grid">
            {visibleClasses.map((classItem) => (
              <ClassCard
                key={classItem.id}
                classItem={classItem}
                isEnrolled={enrolledIds.has(classItem.id)}
                busy={actionClassId === classItem.id}
                onPrimaryAction={() => handlePrimaryAction(classItem)}
                onViewDetails={() => openClassDetails(classItem)}
              />
            ))}
          </div>
        ) : (
          <div className="academy-classes-empty">
            <strong>{searchTerm || category !== "all" ? "No matching classes" : "No classes scheduled yet"}</strong>
            <span>
              {searchTerm || category !== "all"
                ? "Try another search or category."
                : "New sessions will appear here when they are scheduled."}
            </span>
          </div>
        )}
      </section>

      {showDetails && selectedClass && (
        <div className="academy-class-modal-backdrop" onClick={() => setShowDetails(false)}>
          <section
            className="academy-class-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="academy-class-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button type="button" className="academy-class-modal-close" aria-label="Close class details" onClick={() => setShowDetails(false)}>
              <Icon name="close" size={18} />
            </button>
            <span className="academy-classes-eyebrow">CLASS DETAILS</span>
            <h2 id="academy-class-modal-title">{selectedClass.title}</h2>
            <p className="academy-class-modal-description">{selectedClass.description}</p>
            <div className="academy-modal-meta">
              <span><Icon name="users" size={16} />{selectedClass.instructor_name || "Instructor to be announced"}</span>
              <span><Icon name="clock" size={16} />{formatClassDate(selectedClass.starts_at)} · {formatClassTime(selectedClass.starts_at)}</span>
              <span><Icon name="clock" size={16} />{selectedClass.duration_minutes} minutes</span>
            </div>
            <div className="academy-class-resources">
              <ClassResourcesViewer key={selectedClass.id} classId={selectedClass.id} className={selectedClass.title} />
            </div>
            {selectedClass.status === "completed" && enrolledIds.has(selectedClass.id) && (
              <form className="class-rating-form" onSubmit={(event) => void submitRating(event)}>
                <h3>How was this class?</h3>
                <label>
                  Your rating
                  <select value={rating} onChange={(event) => setRating(Number(event.target.value))}>
                    {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} / 5</option>)}
                  </select>
                </label>
                <label>
                  Feedback (optional)
                  <textarea
                    value={ratingFeedback}
                    maxLength={2000}
                    onChange={(event) => setRatingFeedback(event.target.value)}
                    placeholder="What was useful? What could be improved?"
                  />
                </label>
                <button type="submit" disabled={ratingBusy}>{ratingBusy ? "Saving…" : "Submit rating"}</button>
                {ratingMessage && <p role="status">{ratingMessage}</p>}
              </form>
            )}
            {selectedClass.status === "scheduled" && new Date(selectedClass.starts_at) > new Date() && (
              <button
                type="button"
                className="academy-class-modal-action"
                disabled={actionClassId === selectedClass.id}
                onClick={() => void handleEnroll(selectedClass)}
              >
                {actionClassId === selectedClass.id
                  ? "Updating…"
                  : enrolledIds.has(selectedClass.id) ? "Cancel registration" : "Register for class"}
              </button>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
