import { useEffect, useState } from "react";
import type { Route } from "./+types/course-details";
import { AuthGuard } from "../components/auth/auth-guard";
import { API_URL } from "../lib/api";
import { authenticatedFetch as fetch } from "../lib/auth-utils";
import { useNavigate } from "react-router";

interface PreviewLesson {
  id: number;
  title: string;
  position: number;
  estimated_minutes: number;
}

interface CourseModule {
  id: number;
  title: string;
  description: string | null;
  position: number;
  lessons: PreviewLesson[];
}

interface Course {
  id: number;
  title: string;
  description: string;
  level: string;
  estimated_minutes: number;
  price: number;
  currency: string;
  is_free: boolean;
  category: string | null;
  thumbnail_url: string | null;
  requirements: string | null;
  learning_outcomes: string | null;
  instructor_name: string | null;
}

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Course details - AmazonFX Academy" },
    { name: "description", content: "Explore the course curriculum and learning outcomes." },
  ];
}

function CourseDetailsContent({ courseId }: { courseId: string }) {
  const navigate = useNavigate();
  const [course, setCourse] = useState<Course | null>(null);
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const loadCourse = async () => {
      try {
        const [courseResponse, enrollmentResponse] = await Promise.all([
          fetch(`${API_URL}/api/courses/${encodeURIComponent(courseId)}`, {
            credentials: "include",
            signal: controller.signal,
          }),
          fetch(`${API_URL}/api/courses/enrolled`, {
            credentials: "include",
            signal: controller.signal,
          }),
        ]);
        const courseResult = await courseResponse.json() as {
          course?: Course;
          modules?: CourseModule[];
          error?: string;
        };
        if (!courseResponse.ok || !courseResult.course) {
          throw new Error(courseResult.error ?? "Could not load this course.");
        }
        const enrollmentResult = await enrollmentResponse.json() as {
          enrollments?: Array<{ id: number }>;
          error?: string;
        };
        if (!enrollmentResponse.ok) {
          throw new Error(enrollmentResult.error ?? "Could not verify your enrollment.");
        }
        if (controller.signal.aborted) return;
        setCourse(courseResult.course);
        setModules(courseResult.modules ?? []);
        setIsEnrolled((enrollmentResult.enrollments ?? []).some((item) => item.id === courseResult.course?.id));
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setError(loadError instanceof Error ? loadError.message : "Could not load this course.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void loadCourse();
    return () => controller.abort();
  }, [courseId]);

  const enrollForFree = async () => {
    if (!course || enrolling) return;
    setEnrolling(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/courses/${course.id}/enroll`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not enroll in this course.");
      setIsEnrolled(true);
    } catch (enrollError) {
      setError(enrollError instanceof Error ? enrollError.message : "Could not enroll in this course.");
    } finally {
      setEnrolling(false);
    }
  };

  if (loading) {
    return <main className="academy-state" role="status">Loading course details…</main>;
  }
  if (!course) {
    return <main className="academy-state academy-error" role="alert">{error || "Course not found."}</main>;
  }

  const minutes = Number(course.estimated_minutes);
  const price = course.is_free || Number(course.price) === 0
    ? "Free"
    : new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: course.currency || "KES",
      }).format(Number(course.price));

  return (
    <main className="academy-course-detail">
      <a className="academy-back-link" href="/dashboard?tab=Courses">← Back to Academy</a>
      <section className="academy-course-hero">
        <div className="academy-course-hero-copy">
          <div className="academy-meta-row">
            {course.category && <span>{course.category}</span>}
            <span>{course.level}</span>
            {minutes > 0 && <span>{Math.ceil(minutes / 60)}h estimated</span>}
          </div>
          <h1>{course.title}</h1>
          <p>{course.description}</p>
          <div className="academy-instructor">
            Instructor <strong>{course.instructor_name || "AmazonFX Academy"}</strong>
          </div>
          <div className="academy-course-cta">
            <strong>{price}</strong>
            {isEnrolled ? (
              <a className="academy-button" href={`/course/${course.id}`}>Continue learning</a>
            ) : course.is_free || Number(course.price) === 0 ? (
              <button className="academy-button" type="button" onClick={() => void enrollForFree()} disabled={enrolling}>
                {enrolling ? "Enrolling…" : "Enroll for free"}
              </button>
            ) : (
              <button
                className="academy-button"
                type="button"
                onClick={() => navigate(`/dashboard?tab=Courses&checkoutCourseId=${course.id}`)}
              >
                Continue to secure checkout
              </button>
            )}
          </div>
          {error && <p className="academy-inline-error" role="alert">{error}</p>}
        </div>
        <div className="academy-course-hero-art">
          {course.thumbnail_url
            ? <img src={course.thumbnail_url} alt="" />
            : <span aria-hidden="true">AFX<br />ACADEMY</span>}
        </div>
      </section>

      <div className="academy-detail-grid">
        <section className="academy-panel">
          <span className="academy-kicker">WHAT YOU’LL LEARN</span>
          <h2>Course outcomes</h2>
          {course.learning_outcomes
            ? <p className="academy-preformatted">{course.learning_outcomes}</p>
            : <p>Learning outcomes will be added by the course instructor.</p>}
        </section>
        <section className="academy-panel">
          <span className="academy-kicker">BEFORE YOU START</span>
          <h2>Requirements</h2>
          {course.requirements
            ? <p className="academy-preformatted">{course.requirements}</p>
            : <p>No prerequisites have been specified.</p>}
        </section>
      </div>

      <section className="academy-curriculum">
        <div className="academy-section-heading">
          <div><span className="academy-kicker">THE CURRICULUM</span><h2>What you’ll study</h2></div>
          <span>{modules.reduce((count, module) => count + module.lessons.length, 0)} lessons</span>
        </div>
        {modules.length === 0 ? (
          <p className="academy-empty">The curriculum is being prepared.</p>
        ) : modules.map((module) => (
          <details className="academy-module" key={module.id}>
            <summary>
              <span><strong>{module.position + 1}. {module.title}</strong><small>{module.lessons.length} lessons</small></span>
              <span aria-hidden="true">⌄</span>
            </summary>
            {module.description && <p>{module.description}</p>}
            <ol>
              {module.lessons.map((lesson) => (
                <li key={lesson.id}>
                  <span>{lesson.title}</span>
                  {lesson.estimated_minutes > 0 && <small>{lesson.estimated_minutes} min</small>}
                </li>
              ))}
            </ol>
          </details>
        ))}
      </section>
    </main>
  );
}

export default function CourseDetailsPage({ params }: Route.ComponentProps) {
  return (
    <AuthGuard>
      <CourseDetailsContent courseId={params.courseId} />
    </AuthGuard>
  );
}
