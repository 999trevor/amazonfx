import { useCallback, useEffect, useState } from "react";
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
}

interface Enrollment {
  id: number;
}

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

  return (
    <section className="course-catalog-view">
      <header className="catalog-header">
        <span className="eyebrow dark-eyebrow">LEARN AT YOUR PACE</span>
        <h1>Explore courses</h1>
        <p>Browse the courses currently published in the AmazonFX learning catalog.</p>
        <button className="catalog-refresh" type="button" onClick={() => void loadCatalog()} disabled={loading}>
          {loading ? "Loading…" : "Refresh courses"}
        </button>
      </header>

      {error && <p className="catalog-message error" role="alert">{error}</p>}
      {notice && <p className="catalog-message success" role="status">{notice}</p>}
      {loading && <p className="catalog-message" role="status">Loading published courses…</p>}
      {!loading && !error && courses.length === 0 && (
        <div className="catalog-empty">
          <h2>No courses published yet</h2>
          <p>Check back later for new learning materials.</p>
        </div>
      )}

      <div className="catalog-live-list">
        {courses.map((course) => {
          const enrolled = enrolledCourseIds.includes(course.id);
          const free = isFreeCourse(course);
          const duration = Number(course.estimated_minutes);

          return (
            <article className="catalog-live-card" key={course.id}>
              <div className="catalog-live-card-top">
                <span className="catalog-level">{course.level || "All levels"}</span>
                <span className={free ? "catalog-price free" : "catalog-price"}>
                  {free ? "Free" : new Intl.NumberFormat(undefined, {
                    style: "currency",
                    currency: course.currency || "KES",
                  }).format(Number(course.price))}
                </span>
              </div>
              <h2>{course.title}</h2>
              <p>{course.description || "Course details will be added soon."}</p>
              {Number.isFinite(duration) && duration > 0 && (
                <span className="catalog-duration">{Math.ceil(duration / 60)} hour{Math.ceil(duration / 60) === 1 ? "" : "s"} estimated</span>
              )}
              {enrolled ? (
                <a className="catalog-course-action" href={`/course/${course.id}`}>Continue learning</a>
              ) : free ? (
                <button
                  className="catalog-course-action"
                  type="button"
                  onClick={() => void enroll(course)}
                  disabled={enrollingId !== null}
                >
                  {enrollingId === course.id ? "Enrolling…" : "Enroll for free"}
                </button>
              ) : (
                <button className="catalog-course-action" type="button" onClick={() => void openCheckout(course)}>
                  Choose payment
                </button>
              )}
            </article>
          );
        })}
      </div>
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
