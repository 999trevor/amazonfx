import { useCallback, useEffect, useState } from "react";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";

interface EnrolledCourse {
  id: number;
  title: string;
  description: string;
  level: string;
  estimated_minutes: number;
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

function formatDate(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString();
}

export function MyLearning() {
  const [courses, setCourses] = useState<EnrolledCourse[]>([]);
  const [quizResults, setQuizResults] = useState<QuizResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadCourses = useCallback(async () => {
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/courses/enrolled`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const result = await response.json() as {
        enrollments?: EnrolledCourse[];
        recent_quiz_results?: QuizResult[];
        error?: string;
      };
      if (!response.ok) throw new Error(result.error ?? "Could not load your enrolled courses.");
      setCourses(result.enrollments ?? []);
      setQuizResults(result.recent_quiz_results ?? []);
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
                    <div className="my-learning-course-copy">
                      <span className="my-learning-level">{course.level || "All levels"}</span>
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
    </section>
  );
}
