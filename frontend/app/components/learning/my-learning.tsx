import { useCallback, useEffect, useState } from "react";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";

interface EnrolledCourse {
  id: number;
  title: string;
  description: string;
  level: string;
  estimated_minutes: number;
  thumbnail_url: string | null;
  category: string | null;
  price: number;
  is_free: boolean;
  enrolled_at: string;
  completed_at: string | null;
  payment_status: string;
  payment_amount: number | null;
  lesson_count: number | string;
  completed_lessons: number | string;
  last_lesson_id: number | null;
  last_lesson_title: string | null;
  last_accessed_at: string | null;
}

interface QuizResult {
  id: number;
  course_id: number;
  course_title: string;
  quiz_title: string;
  score: number | string | null;
  percentage: number | string | null;
  completed_at: string;
}

interface SavedCourse {
  id: number;
  title: string;
  level: string;
  category: string | null;
  thumbnail_url: string | null;
}

interface SavedLesson {
  lesson_id: number;
  lesson_title: string;
  course_id: number;
  course_title: string;
  estimated_minutes: number;
}

interface Certificate {
  id: number;
  certificate_number: string;
  issued_at: string;
  course_id: number;
  course_title: string;
  level: string;
  student_name: string;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString();
}

export function MyLearning() {
  const [courses, setCourses] = useState<EnrolledCourse[]>([]);
  const [quizResults, setQuizResults] = useState<QuizResult[]>([]);
  const [savedCourses, setSavedCourses] = useState<SavedCourse[]>([]);
  const [savedLessons, setSavedLessons] = useState<SavedLesson[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [selectedCertificate, setSelectedCertificate] = useState<Certificate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadCourses = useCallback(async () => {
    setError("");
    try {
      const [response, savedResponse, certificateResponse] = await Promise.all([
        fetch(`${API_URL}/api/courses/enrolled`, {
          credentials: "include",
          headers: getAuthHeaders(),
        }),
        fetch(`${API_URL}/api/courses/saved`, {
          credentials: "include",
          headers: getAuthHeaders(),
        }),
        fetch(`${API_URL}/api/courses/certificates`, {
          credentials: "include",
          headers: getAuthHeaders(),
        }),
      ]);
      const result = await response.json() as {
        enrollments?: EnrolledCourse[];
        recent_quiz_results?: QuizResult[];
        error?: string;
      };
      if (!response.ok) throw new Error(result.error ?? "Could not load your enrolled courses.");
      const saved = await savedResponse.json() as {
        courses?: SavedCourse[];
        lessons?: SavedLesson[];
        error?: string;
      };
      if (!savedResponse.ok) throw new Error(saved.error ?? "Could not load your saved learning.");
      const certificateData = await certificateResponse.json() as {
        certificates?: Certificate[];
        error?: string;
      };
      if (!certificateResponse.ok) throw new Error(certificateData.error ?? "Could not load your certificates.");
      setCourses(result.enrollments ?? []);
      setQuizResults(result.recent_quiz_results ?? []);
      setSavedCourses(saved.courses ?? []);
      setSavedLessons(saved.lessons ?? []);
      setCertificates(certificateData.certificates ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load your enrolled courses.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  const completed = courses.filter((course) => course.completed_at).length;
  const completedLessons = courses.reduce((total, course) => total + Number(course.completed_lessons || 0), 0);
  const totalLessons = courses.reduce((total, course) => total + Number(course.lesson_count || 0), 0);

  if (loading) {
    return <section className="my-learning-page"><p className="catalog-message" role="status">Loading your learning…</p></section>;
  }

  return (
    <section className="my-learning-page">
      <header className="my-learning-heading">
        <div>
          <span className="eyebrow dark-eyebrow">YOUR LEARNING SPACE</span>
          <h1>My learning</h1>
          <p>Access enrolled courses and continue where you left off.</p>
        </div>
        <a className="primary-button my-learning-browse" href="/dashboard?tab=Courses">Browse courses</a>
      </header>

      {error && (
        <div className="my-learning-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void loadCourses()}>Try again</button>
        </div>
      )}

      {!error && (
        <>
          <div className="my-learning-stats">
            <article><span>Enrolled</span><strong>{courses.length}</strong></article>
            <article><span>Completed</span><strong>{completed}</strong></article>
            <article><span>In progress</span><strong>{courses.length - completed}</strong></article>
            <article><span>Lessons completed</span><strong>{completedLessons} / {totalLessons}</strong></article>
            <article><span>Certificates</span><strong>{certificates.length}</strong></article>
          </div>

          <section className="my-learning-quiz-panel" aria-labelledby="my-learning-quiz-title">
            <div className="my-learning-quiz-heading">
              <span className="eyebrow dark-eyebrow">LEARNING CHECKPOINTS</span>
              <h2 id="my-learning-quiz-title">Recent quiz results</h2>
            </div>
            {quizResults.length > 0 ? (
              <div className="my-learning-quiz-list">
                {quizResults.map((result) => {
                  const percentage = result.percentage === null ? null : Number(result.percentage);
                  const score = result.score === null ? null : Number(result.score);
                  return (
                    <article key={result.id}>
                      <div>
                        <strong>{result.quiz_title}</strong>
                        <span>{result.course_title}</span>
                        <small>{formatDate(result.completed_at)}</small>
                      </div>
                      <span className="my-learning-quiz-score">
                        {percentage !== null && Number.isFinite(percentage)
                          ? `${Math.round(percentage)}%`
                          : score !== null && Number.isFinite(score)
                            ? `${score} pts`
                            : "Completed"}
                      </span>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="my-learning-quiz-empty">Completed quiz results will appear here.</p>
            )}
          </section>

          <section className="academy-section saved-learning-section" aria-labelledby="saved-courses-title">
            <div className="academy-section-heading">
              <div><span className="academy-kicker">BOOKMARKED FOR LATER</span><h2 id="saved-courses-title">Saved courses</h2></div>
              <a href="/dashboard?tab=Courses">Browse courses <span aria-hidden="true">→</span></a>
            </div>
            {savedCourses.length === 0 ? (
              <p className="academy-empty">Save a course from the catalog to find it here.</p>
            ) : (
              <div className="academy-course-grid">
                {savedCourses.map((course) => (
                  <article className="academy-saved-course" key={course.id}>
                    <div className="academy-card-image">
                      {course.thumbnail_url
                        ? <img src={course.thumbnail_url} alt="" />
                        : <span aria-hidden="true">AFX</span>}
                    </div>
                    <div><span className="academy-course-category">{course.category || course.level}</span><h3>{course.title}</h3></div>
                    <a className="academy-course-detail-link" href={`/courses/${course.id}`}>View course <span aria-hidden="true">→</span></a>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="academy-section" aria-labelledby="saved-lessons-title">
            <div className="academy-section-heading">
              <div><span className="academy-kicker">YOUR QUICK ACCESS</span><h2 id="saved-lessons-title">Saved lessons</h2></div>
            </div>
            {savedLessons.length === 0 ? (
              <p className="academy-empty">Save lessons from the player for quick access later.</p>
            ) : (
              <div className="academy-saved-lessons">
                {savedLessons.map((lesson) => (
                  <a key={lesson.lesson_id} href={`/course/${lesson.course_id}?lesson=${lesson.lesson_id}`}>
                    <span><strong>{lesson.lesson_title}</strong><small>{lesson.course_title}</small></span>
                    <span aria-hidden="true">→</span>
                  </a>
                ))}
              </div>
            )}
          </section>

          <section className="academy-section" aria-labelledby="certificates-title">
            <div className="academy-section-heading">
              <div><span className="academy-kicker">YOUR ACHIEVEMENTS</span><h2 id="certificates-title">Certificates</h2></div>
            </div>
            {certificates.length === 0 ? (
              <p className="academy-empty">Certificates issued for completed courses will appear here.</p>
            ) : (
              <div className="academy-certificate-list">
                {certificates.map((certificate) => (
                  <article key={certificate.id}>
                    <div><strong>{certificate.course_title}</strong><small>Issued {formatDate(certificate.issued_at)} · {certificate.certificate_number}</small></div>
                    <button className="academy-button" type="button" onClick={() => setSelectedCertificate(certificate)}>View certificate</button>
                  </article>
                ))}
              </div>
            )}
          </section>

          {courses.length === 0 ? (
            <div className="my-learning-empty">
              <h2>Your learning starts here</h2>
              <p>You haven’t enrolled in a course yet. Browse the catalog to find your first course.</p>
              <a className="primary-button" href="/dashboard?tab=Courses">Explore courses</a>
            </div>
          ) : (
            <div className="my-learning-list">
              {courses.map((course) => {
                const isComplete = Boolean(course.completed_at);
                const minutes = Number(course.estimated_minutes);
                const lessonCount = Math.max(0, Number(course.lesson_count) || 0);
                const courseCompletedLessons = Math.min(
                  lessonCount,
                  Math.max(0, Number(course.completed_lessons) || 0)
                );
                const progressPercent = isComplete
                  ? 100
                  : lessonCount > 0
                    ? Math.round((courseCompletedLessons / lessonCount) * 100)
                    : 0;
                const resumeUrl = `/course/${course.id}${
                  course.last_lesson_id ? `?lesson=${encodeURIComponent(String(course.last_lesson_id))}` : ""
                }`;
                return (
                  <article className="my-learning-course" key={course.id}>
                    <div className="my-learning-course-image">
                      {course.thumbnail_url
                        ? <img src={course.thumbnail_url} alt="" />
                        : <span aria-hidden="true">AFX<br />ACADEMY</span>}
                    </div>
                    <div className="my-learning-course-copy">
                      <span className="my-learning-level">{course.category || course.level || "Trading"}</span>
                      <h2>{course.title}</h2>
                      <p>{course.description || "No course description is available yet."}</p>
                      <div
                        className="my-learning-progress"
                        role="progressbar"
                        aria-label={`${course.title} lesson progress`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={progressPercent}
                      >
                        <span style={{ width: `${progressPercent}%` }} />
                      </div>
                      <div className="my-learning-progress-details">
                        <span>{courseCompletedLessons} of {lessonCount} lessons · {progressPercent}%</span>
                        <span>
                          {course.last_lesson_title
                            ? `Last opened: ${course.last_lesson_title}`
                            : "No lessons started yet"}
                        </span>
                      </div>
                      <small>
                        Enrolled {formatDate(course.enrolled_at)}
                        {course.last_accessed_at ? ` · Last studied ${formatDate(course.last_accessed_at)}` : ""}
                        {Number.isFinite(minutes) && minutes > 0 ? ` · ${Math.ceil(minutes / 60)} hour${Math.ceil(minutes / 60) === 1 ? "" : "s"} estimated` : ""}
                      </small>
                    </div>
                    <div className="my-learning-course-action">
                      <span className={isComplete ? "my-learning-status complete" : "my-learning-status"}>
                        {isComplete ? "Completed" : "In progress"}
                      </span>
                      <a className="primary-button" href={resumeUrl}>
                        {isComplete ? "Review course" : "Continue learning"}
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
      {selectedCertificate && (
        <div className="academy-certificate-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedCertificate(null);
        }}>
          <section className="academy-certificate-print" role="dialog" aria-modal="true" aria-labelledby="academy-certificate-title">
            <button type="button" className="academy-certificate-close" onClick={() => setSelectedCertificate(null)}>Close</button>
            <div className="academy-certificate-mark">AMAZONFX <span>ACADEMY</span></div>
            <span className="academy-kicker">CERTIFICATE OF COMPLETION</span>
            <h2 id="academy-certificate-title">{selectedCertificate.course_title}</h2>
            <p>This certificate is presented to</p>
            <strong className="academy-certificate-student">{selectedCertificate.student_name}</strong>
            <p>for completing the course on {formatDate(selectedCertificate.issued_at)}.</p>
            <small>Certificate reference: {selectedCertificate.certificate_number}</small>
            <button className="academy-button academy-print-button" type="button" onClick={() => window.print()}>Print or save as PDF</button>
          </section>
        </div>
      )}
    </section>
  );
}
