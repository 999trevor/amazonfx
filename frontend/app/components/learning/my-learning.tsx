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
}

export function MyLearning() {
  const [courses, setCourses] = useState<EnrolledCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadCourses = useCallback(async () => {
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/courses/enrolled`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const result = await response.json() as { enrollments?: EnrolledCourse[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not load your enrolled courses.");
      setCourses(result.enrollments ?? []);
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
          </div>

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
                return (
                  <article className="my-learning-course" key={course.id}>
                    <div className="my-learning-course-copy">
                      <span className="my-learning-level">{course.level || "All levels"}</span>
                      <h2>{course.title}</h2>
                      <p>{course.description || "No course description is available yet."}</p>
                      <small>
                        Enrolled {new Date(course.enrolled_at).toLocaleDateString()}
                        {Number.isFinite(minutes) && minutes > 0 ? ` · ${Math.ceil(minutes / 60)} hour${Math.ceil(minutes / 60) === 1 ? "" : "s"} estimated` : ""}
                      </small>
                    </div>
                    <div className="my-learning-course-action">
                      <span className={isComplete ? "my-learning-status complete" : "my-learning-status"}>
                        {isComplete ? "Completed" : "In progress"}
                      </span>
                      <a className="primary-button" href={`/course/${course.id}`}>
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
