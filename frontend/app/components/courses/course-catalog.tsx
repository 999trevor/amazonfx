import { useCallback, useEffect, useRef, useState } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch, getAuthHeaders } from "../../lib/auth-utils";

interface Course {
  id: number;
  title: string;
  description: string;
  level: string;
  estimated_minutes: number;
  price: number;
  currency: "KES" | "USD";
  is_free: boolean;
  category: string | null;
  thumbnail_url: string | null;
  instructor_name: string | null;
  is_featured: boolean;
}

interface Enrollment {
  id: number;
  title: string;
  description: string;
  level: string;
  estimated_minutes: number;
  thumbnail_url: string | null;
  completed_at: string | null;
  lesson_count: number | string;
  completed_lessons: number | string;
  last_lesson_id: number | null;
  last_lesson_title: string | null;
  last_accessed_at: string | null;
}

interface SavedCourse {
  id: number;
}

const ACADEMY_CATEGORIES = [
  "Forex Fundamentals",
  "Smart Money Concepts",
  "Technical Analysis",
  "Price Action",
  "Risk Management",
  "Trading Psychology",
  "Algorithmic Trading",
  "Advanced Trading Strategies",
];

type PaymentProvider = "mpesa" | "paystack";
type PaymentMethod = {
  provider: PaymentProvider;
  label: string;
  primary: boolean;
  available: boolean;
  reason: string | null;
};

function isFreeCourse(course: Course) {
  return course.is_free === true || Number(course.is_free) === 1 || Number(course.price) === 0;
}

export function CourseCatalog() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [catalogHasMore, setCatalogHasMore] = useState(false);
  const [loadingMoreCourses, setLoadingMoreCourses] = useState(false);
  const [enrolledCourseIds, setEnrolledCourseIds] = useState<number[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [savedCourseIds, setSavedCourseIds] = useState<number[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [enrollingId, setEnrollingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [checkoutCourse, setCheckoutCourse] = useState<Course | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [conversionQuote, setConversionQuote] = useState<{
    amount: number;
    currency: "KES";
    exchange_rate: number;
    rate_date: string;
  } | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<PaymentProvider | null>(null);
  const [mpesaPhone, setMpesaPhone] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const checkoutRequested = useRef(false);

  const loadCatalog = useCallback(async () => {
    setError("");
    try {
      const [coursesResponse, enrollmentResponse] = await Promise.all([
        fetch(`${API_URL}/api/courses`, { credentials: "include" }),
        fetch(`${API_URL}/api/courses/enrolled`, {
          credentials: "include",
          headers: getAuthHeaders(),
        }),
      ]);

      const coursesData = await coursesResponse.json() as {
        courses?: Course[];
        pagination?: { has_more?: boolean };
        error?: string;
      };
      if (!coursesResponse.ok) {
        throw new Error(coursesData.error ?? "Could not load courses.");
      }

      const enrollmentData = await enrollmentResponse.json() as { enrollments?: Enrollment[]; error?: string };
      if (!enrollmentResponse.ok) {
        throw new Error(enrollmentData.error ?? "Could not load your enrollments. Please sign in again.");
      }

      setCourses(coursesData.courses ?? []);
      setCatalogHasMore(Boolean(coursesData.pagination?.has_more));
      setEnrolledCourseIds((enrollmentData.enrollments ?? []).map((enrollment) => enrollment.id));
      setEnrollments(enrollmentData.enrollments ?? []);
      const savedResponse = await fetch(`${API_URL}/api/courses/saved`, { credentials: "include" });
      const savedData = await savedResponse.json() as { courses?: SavedCourse[]; error?: string };
      if (!savedResponse.ok) throw new Error(savedData.error ?? "Could not load saved courses.");
      setSavedCourseIds((savedData.courses ?? []).map((course) => course.id));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load the course catalog.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMoreCourses = async () => {
    if (loadingMoreCourses || !catalogHasMore) return;
    setLoadingMoreCourses(true);
    setError("");
    try {
      const offset = courses.length;
      const response = await fetch(`${API_URL}/api/courses?limit=20&offset=${offset}`, { credentials: "include" });
      const result = await response.json() as {
        courses?: Course[];
        pagination?: { has_more?: boolean };
        error?: string;
      };
      if (!response.ok) throw new Error(result.error ?? "Could not load more courses.");
      const nextCourses = result.courses ?? [];
      setCourses((current) => {
        const existingIds = new Set(current.map((course) => course.id));
        return [...current, ...nextCourses.filter((course) => !existingIds.has(course.id))];
      });
      setCatalogHasMore(Boolean(result.pagination?.has_more));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load more courses.");
    } finally {
      setLoadingMoreCourses(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (loading || checkoutRequested.current || typeof window === "undefined") return;
    const requestedCourseId = Number(new URLSearchParams(window.location.search).get("checkoutCourseId"));
    const course = courses.find((candidate) => candidate.id === requestedCourseId);
    if (!course) return;
    checkoutRequested.current = true;
    void openCheckout(course);
  }, [courses, loading]);

  useEffect(() => {
    if (!paymentReference) return;
    let active = true;
    let checking = false;

    async function checkPayment() {
      if (checking) return;
      checking = true;
      try {
        const response = await fetch(`${API_URL}/api/payments/${encodeURIComponent(paymentReference)}/verify`, {
          credentials: "include",
          headers: getAuthHeaders(),
        });
        const result = await response.json() as { payment?: { status: string; course_id: number }; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not check payment status.");
        if (!active || !result.payment) return;
        setError("");
        if (result.payment.status === "completed") {
          setEnrolledCourseIds((current) => [...new Set([...current, Number(result.payment!.course_id)])]);
          setNotice(`Payment received. You’re enrolled in ${checkoutCourse?.title ?? "your course"}.`);
          setPaymentReference("");
          setCheckoutCourse(null);
          void loadCatalog();
        } else if (result.payment.status === "failed" || result.payment.status === "cancelled") {
          setError("The payment was not completed. You can try again.");
          setPaymentReference("");
        }
      } catch (paymentError) {
        if (active) setError(paymentError instanceof Error ? paymentError.message : "Could not check payment status.");
      } finally {
        checking = false;
      }
    }

    void checkPayment();
    const interval = window.setInterval(() => void checkPayment(), 5000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [paymentReference, checkoutCourse, loadCatalog]);

  async function enroll(course: Course) {
    if (!isFreeCourse(course)) return;
    setEnrollingId(course.id);
    setError("");
    setNotice("");

    try {
      const response = await fetch(`${API_URL}/api/courses/${course.id}/enroll`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({}),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not enroll in this course.");
      setEnrolledCourseIds((current) => [...new Set([...current, course.id])]);
      setNotice(`You’re enrolled in ${course.title}.`);
    } catch (enrollError) {
      setError(enrollError instanceof Error ? enrollError.message : "Could not enroll in this course.");
    } finally {
      setEnrollingId(null);
    }
  }

  async function openCheckout(course: Course) {
    setCheckoutCourse(course);
    setSelectedProvider(null);
    setPaymentMethods([]);
    setConversionQuote(null);
    setMpesaPhone("");
    setError("");
    try {
      const params = new URLSearchParams({
        currency: course.currency || "KES",
        amount: String(course.price),
      });
      const response = await fetch(`${API_URL}/api/payments/methods?${params}`);
      const result = await response.json() as {
        methods?: PaymentMethod[];
        conversion?: { amount: number; currency: "KES"; exchange_rate: number; rate_date: string } | null;
        error?: string;
      };
      if (!response.ok) throw new Error(result.error ?? "Could not load payment methods.");
      const methods = result.methods ?? [];
      setPaymentMethods(methods);
      setConversionQuote(result.conversion ?? null);
      setSelectedProvider(
        methods.find((method) => method.provider === "paystack" && method.available)?.provider
          ?? methods.find((method) => method.available)?.provider
          ?? null,
      );
    } catch (methodsError) {
      setError(methodsError instanceof Error ? methodsError.message : "Could not load payment methods.");
    }
  }

  async function beginCheckout() {
    if (!checkoutCourse || !selectedProvider) return;
    setCheckoutLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/payments/courses/${checkoutCourse.id}/checkout`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          provider: selectedProvider,
          ...(selectedProvider === "mpesa" ? { phone: mpesaPhone } : {}),
        }),
      });
      const result = await response.json() as {
        payment?: { reference: string };
        access_code?: string;
        authorization_url?: string;
        message?: string;
        error?: string;
      };
      if (!response.ok || !result.payment) throw new Error(result.error ?? "Could not start checkout.");
      if (selectedProvider === "paystack") {
        if (!result.authorization_url) throw new Error("Paystack did not return the checkout link.");
        window.location.assign(result.authorization_url);
        return;
      }
      setPaymentReference(result.payment.reference);
      setNotice(result.message ?? "Check your phone and complete the M-Pesa prompt.");
    } catch (checkoutError) {
      setError(checkoutError instanceof Error ? checkoutError.message : "Could not start checkout.");
    } finally {
      setCheckoutLoading(false);
    }
  }

  async function toggleSavedCourse(course: Course) {
    const saved = savedCourseIds.includes(course.id);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/courses/${course.id}/saved`, {
        method: saved ? "DELETE" : "PUT",
        credentials: "include",
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not update saved courses.");
      setSavedCourseIds((current) => saved
        ? current.filter((id) => id !== course.id)
        : [...new Set([...current, course.id])]);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not update saved courses.");
    }
  }

  const featuredCourse = courses.find((course) => course.is_featured);
  const categories = [...new Set([
    ...ACADEMY_CATEGORIES,
    ...courses.map((course) => course.category?.trim()).filter((value): value is string => Boolean(value)),
  ])];
  const visibleCourses = categoryFilter
    ? courses.filter((course) => course.category?.trim().toLowerCase() === categoryFilter.toLowerCase())
    : courses;
  const activeEnrollments = enrollments.filter((enrollment) => !enrollment.completed_at);

  return (
    <section className="course-catalog-view academy-home">
      <header className="academy-hero">
        <div className="academy-hero-copy">
          <span className="academy-kicker">AMAZONFX ACADEMY</span>
          <h1>Master the Markets.</h1>
          <p>Learn. Practice. Improve.</p>
          <a className="academy-button" href="#academy-courses">Explore courses</a>
        </div>
        {featuredCourse ? (
          <article className="academy-featured">
            <span className="academy-kicker">FEATURED COURSE</span>
            <div className="academy-featured-image">
              {featuredCourse.thumbnail_url
                ? <img src={featuredCourse.thumbnail_url} alt="" />
                : <span aria-hidden="true">AFX<br />ACADEMY</span>}
            </div>
            <div>
              <span className="academy-course-category">{featuredCourse.category || featuredCourse.level}</span>
              <h2>{featuredCourse.title}</h2>
              <a href={`/courses/${featuredCourse.id}`}>Explore featured course <span aria-hidden="true">→</span></a>
            </div>
          </article>
        ) : (
          <div className="academy-featured-placeholder">
            <span className="academy-kicker">YOUR NEXT STEP</span>
            <strong>Build your trading knowledge with structured lessons.</strong>
            <a href="#academy-courses">Browse the catalog <span aria-hidden="true">→</span></a>
          </div>
        )}
      </header>

      {error && <p className="catalog-message error" role="alert">{error}</p>}
      {notice && <p className="catalog-message success" role="status">{notice}</p>}
      {loading && <p className="catalog-message" role="status">Loading published courses…</p>}

      {activeEnrollments.length > 0 && (
        <section className="academy-section" aria-labelledby="academy-continue-title">
          <div className="academy-section-heading">
            <div><span className="academy-kicker">PICK UP WHERE YOU LEFT OFF</span><h2 id="academy-continue-title">Continue learning</h2></div>
            <a href="/learning">All my learning <span aria-hidden="true">→</span></a>
          </div>
          <div className="academy-continue-grid">
            {activeEnrollments.slice(0, 3).map((enrollment) => {
              const lessonCount = Number(enrollment.lesson_count) || 0;
              const completedCount = Number(enrollment.completed_lessons) || 0;
              const progress = lessonCount > 0 ? Math.round((completedCount / lessonCount) * 100) : 0;
              return (
                <article className="academy-continue-card" key={enrollment.id}>
                  <div className="academy-card-image">
                    {enrollment.thumbnail_url
                      ? <img src={enrollment.thumbnail_url} alt="" />
                      : <span aria-hidden="true">AFX</span>}
                  </div>
                  <div className="academy-continue-copy">
                    <span className="academy-course-category">{enrollment.level}</span>
                    <h3>{enrollment.title}</h3>
                    <p>{enrollment.last_lesson_title ? `Resume: ${enrollment.last_lesson_title}` : "Start your first lesson"}</p>
                    <div className="academy-progress-track" role="progressbar" aria-label={`${enrollment.title} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
                      <span style={{ width: `${progress}%` }} />
                    </div>
                    <small>{progress}% complete</small>
                    <a className="academy-button" href={`/course/${enrollment.id}${enrollment.last_lesson_id ? `?lesson=${enrollment.last_lesson_id}` : ""}`}>
                      Continue learning
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section className="academy-section" id="academy-courses" aria-labelledby="academy-courses-title">
        <div className="academy-section-heading">
          <div><span className="academy-kicker">LEARN AT YOUR PACE</span><h2 id="academy-courses-title">Explore the courses</h2></div>
          <button className="catalog-refresh" type="button" onClick={() => void loadCatalog()} disabled={loading}>
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>
        {categories.length > 0 && (
          <nav className="academy-category-nav" aria-label="Course categories">
            <button type="button" className={!categoryFilter ? "active" : ""} onClick={() => setCategoryFilter(null)}>All courses</button>
            {categories.map((category) => (
              <button
                type="button"
                key={category}
                className={categoryFilter === category ? "active" : ""}
                onClick={() => setCategoryFilter(category)}
              >
                {category}
              </button>
            ))}
          </nav>
        )}

        {!loading && !error && visibleCourses.length === 0 && (
          <div className="catalog-empty">
            <h2>{courses.length === 0 ? "No courses published yet" : "No courses in this category"}</h2>
            <p>{courses.length === 0 ? "Published courses will appear here when they are ready." : "Choose another category to browse available courses."}</p>
          </div>
        )}

        <div className="academy-course-grid">
          {visibleCourses.map((course) => {
            const enrolled = enrolledCourseIds.includes(course.id);
            const free = isFreeCourse(course);
            const duration = Number(course.estimated_minutes);
            const saved = savedCourseIds.includes(course.id);

            return (
              <article className="academy-course-card" key={course.id}>
                <div className="academy-card-image">
                  {course.thumbnail_url
                    ? <img src={course.thumbnail_url} alt="" />
                    : <span aria-hidden="true">AFX<br />ACADEMY</span>}
                  {course.is_featured && <span className="academy-featured-badge">FEATURED</span>}
                  <button
                    className={`academy-save-button${saved ? " saved" : ""}`}
                    type="button"
                    aria-label={saved ? `Remove ${course.title} from saved courses` : `Save ${course.title}`}
                    aria-pressed={saved}
                    onClick={() => void toggleSavedCourse(course)}
                  >
                    {saved ? "♥" : "♡"}
                  </button>
                </div>
                <div className="academy-course-card-body">
                  <div className="academy-course-card-meta">
                    <span>{course.category || course.level || "Trading"}</span>
                    <span>{free ? "Free" : new Intl.NumberFormat(undefined, {
                      style: "currency",
                      currency: course.currency || "KES",
                    }).format(Number(course.price))}</span>
                  </div>
                  <h3>{course.title}</h3>
                  <p>{course.description}</p>
                  <div className="academy-course-facts">
                    <span>{course.instructor_name || "AmazonFX Academy"}</span>
                    {Number.isFinite(duration) && duration > 0 && <span>{Math.ceil(duration / 60)}h</span>}
                    <span>{course.level}</span>
                  </div>
                  <a className="academy-course-detail-link" href={`/courses/${course.id}`}>View course details <span aria-hidden="true">→</span></a>
                  {enrolled ? (
                    <a className="academy-button academy-card-action" href={`/course/${course.id}`}>Continue learning</a>
                  ) : free ? (
                    <button className="academy-button academy-card-action" type="button" onClick={() => void enroll(course)} disabled={enrollingId !== null}>
                      {enrollingId === course.id ? "Enrolling…" : "Enroll for free"}
                    </button>
                  ) : (
                    <button className="academy-button academy-card-action" type="button" onClick={() => void openCheckout(course)}>
                      Choose payment
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
      {catalogHasMore && (
        <button className="catalog-refresh" type="button" onClick={() => void loadMoreCourses()} disabled={loadingMoreCourses}>
          {loadingMoreCourses ? "Loading…" : "Load more courses"}
        </button>
      )}
      {checkoutCourse && (
        <div className="checkout-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !paymentReference) setCheckoutCourse(null);
        }}>
          <section className="checkout-dialog" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
            <button className="checkout-close" type="button" aria-label="Close checkout" onClick={() => {
              if (!paymentReference) setCheckoutCourse(null);
            }} disabled={Boolean(paymentReference)}>×</button>
            <span className="eyebrow dark-eyebrow">SECURE COURSE CHECKOUT</span>
            <h2 id="checkout-title">{checkoutCourse.title}</h2>
            <p className="checkout-price">
              {new Intl.NumberFormat(undefined, { style: "currency", currency: checkoutCourse.currency || "KES" }).format(Number(checkoutCourse.price))}
            </p>
            {conversionQuote && (
              <p className="checkout-conversion">
                Paystack will charge {new Intl.NumberFormat(undefined, { style: "currency", currency: conversionQuote.currency, maximumFractionDigits: 0 }).format(conversionQuote.amount)}
                {` at USD/KES ${conversionQuote.exchange_rate} (CBK rate dated ${conversionQuote.rate_date}).`}
              </p>
            )}
            <p>Choose how you’d like to pay:</p>
            <div className="checkout-methods">
              {paymentMethods.map((method) => (
                <button
                  type="button"
                  key={method.provider}
                  className={`checkout-method ${selectedProvider === method.provider ? "selected" : ""}`}
                  disabled={!method.available || Boolean(paymentReference)}
                  aria-pressed={selectedProvider === method.provider}
                  onClick={() => setSelectedProvider(method.provider)}
                >
                  <strong className="checkout-method-title">
                    {method.label}
                    {method.primary && <span className="checkout-primary-badge">Primary</span>}
                  </strong>
                  <span>{method.available ? "Available" : method.reason}</span>
                </button>
              ))}
              {paymentMethods.length === 0 && !error && <span className="checkout-loading">Loading payment methods…</span>}
            </div>
            {selectedProvider === "mpesa" && (
              <label className="checkout-phone">
                M-Pesa phone number
                <input
                  type="tel"
                  autoComplete="tel"
                  placeholder="0712 345 678"
                  value={mpesaPhone}
                  onChange={(event) => setMpesaPhone(event.target.value)}
                />
              </label>
            )}
            {paymentReference && <p className="checkout-pending" role="status">Waiting for payment confirmation. Keep this page open while we verify your payment.</p>}
            {error && <p className="checkout-error" role="alert">{error}</p>}
            {!paymentReference && (
              <button
                type="button"
                className="primary-button checkout-submit"
                disabled={!selectedProvider || checkoutLoading}
                onClick={() => void beginCheckout()}
              >
                {checkoutLoading
                  ? "Starting checkout…"
                  : selectedProvider === "mpesa"
                    ? "Send M-Pesa prompt"
                    : selectedProvider === "paystack"
                      ? "Continue to Paystack"
                      : paymentMethods.length === 0 && !error
                        ? "Loading payment methods…"
                        : "No payment method available"}
              </button>
            )}
            <p className="checkout-security-note">Course access is granted only after the payment provider confirms successful payment.</p>
          </section>
        </div>
      )}
    </section>
  );
}
