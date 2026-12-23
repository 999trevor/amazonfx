import { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";
import { CourseAssessments } from "./course-assessments";

interface Lesson {
  id: number;
  module_id: number | null;
  title: string;
  content: string;
  position: number;
  estimated_minutes: number;
  progress_status: "not_started" | "in_progress" | "completed";
  last_accessed_at: string | null;
  materials: LessonMaterial[];
}

interface LessonMaterial {
  id: number;
  title: string;
  type: "video" | "pdf" | "image" | "document" | "link";
  url: string;
  size_mb: number | null;
  position: number;
}

interface CourseModule {
  id: number;
  title: string;
  description: string | null;
  position: number;
}

interface Course {
  id: number;
  title: string;
  description: string;
  level: string;
  estimated_minutes: number;
  price: number;
  is_free: boolean;
  thumbnail_url: string | null;
  instructor_name: string | null;
}

export function CourseLessons({ courseId: initialCourseId }: { courseId?: string }) {
  const [courseId] = useState(initialCourseId);
  
  const [course, setCourse] = useState<Course | null>(null);
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [completed, setCompleted] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [completionError, setCompletionError] = useState("");
  const [savingLessonId, setSavingLessonId] = useState<number | null>(null);
  const [progressError, setProgressError] = useState("");
  const [savedLessonIds, setSavedLessonIds] = useState<number[]>([]);

  useEffect(() => {
    if (!courseId) {
      // Redirect to learning if no courseId
      if (typeof window !== "undefined") {
        window.location.href = "/learning";
      }
      return;
    }
    fetchCourse();
  }, [courseId]);

  const fetchCourse = async () => {
    try {
      const url = `${API_URL}/api/courses/${courseId}/lessons`;
      const [response, savedResponse] = await Promise.all([
        fetch(url, { credentials: "include", headers: getAuthHeaders() }),
        fetch(`${API_URL}/api/courses/saved`, { credentials: "include", headers: getAuthHeaders() }),
      ]);

      if (response.ok) {
        const data = await response.json() as {
          course: Course;
          modules?: CourseModule[];
          lessons?: Lesson[];
          completed?: boolean;
        };
        setCourse(data.course);
        setModules(data.modules ?? []);
        setLessons(data.lessons || []);
        setCompleted(Boolean(data.completed));
        if (savedResponse.ok) {
          const savedData = await savedResponse.json() as { lessons?: Array<{ lesson_id: number }> };
          setSavedLessonIds((savedData.lessons ?? []).map((lesson) => lesson.lesson_id));
        }
        if (data.lessons && data.lessons.length > 0) {
          const requestedLessonId = typeof window === "undefined"
            ? Number.NaN
            : Number(new URLSearchParams(window.location.search).get("lesson"));
          const requestedLesson = data.lessons.find((lesson) => lesson.id === requestedLessonId);
          setSelectedLesson(
            requestedLesson
              ?? data.lessons.find((lesson) => lesson.progress_status === "in_progress")
              ?? data.lessons[0]
          );
        }
      } else {
        const errorData = await response.json().catch(() => ({})) as { error?: string };
        setError(errorData.error ?? "Could not load this course.");
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not reach the AmazonFX API.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!courseId || !selectedLesson) return;
    const controller = new AbortController();
    const lessonId = selectedLesson.id;

    const trackLessonVisit = async () => {
      try {
        const response = await fetch(`${API_URL}/api/courses/${courseId}/lessons/${lessonId}/progress`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          body: JSON.stringify({ status: "in_progress" }),
          signal: controller.signal,
        });
        const result = await response.json() as { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not save lesson progress.");
        setProgressError("");
        setLessons((currentLessons) => currentLessons.map((lesson) =>
          lesson.id === lessonId && lesson.progress_status !== "completed"
            ? { ...lesson, progress_status: "in_progress" }
            : lesson
        ));
      } catch (trackingError) {
        if (controller.signal.aborted) return;
        setProgressError(
          trackingError instanceof Error ? trackingError.message : "Could not save lesson progress."
        );
      }
    };

    void trackLessonVisit();
    return () => controller.abort();
  }, [courseId, selectedLesson?.id]);

  const markLessonComplete = async () => {
    if (!courseId || !selectedLesson || savingLessonId !== null) return;
    const lessonId = selectedLesson.id;
    setSavingLessonId(lessonId);
    setProgressError("");
    try {
      const response = await fetch(`${API_URL}/api/courses/${courseId}/lessons/${lessonId}/progress`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ status: "completed" }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not save lesson progress.");
      setLessons((currentLessons) => currentLessons.map((lesson) =>
        lesson.id === lessonId ? { ...lesson, progress_status: "completed" } : lesson
      ));
    } catch (trackingError) {
      setProgressError(
        trackingError instanceof Error ? trackingError.message : "Could not save lesson progress."
      );
    } finally {
      setSavingLessonId(null);
    }
  };

  const toggleSavedLesson = async () => {
    if (!courseId || !selectedLesson) return;
    const saved = savedLessonIds.includes(selectedLesson.id);
    setProgressError("");
    try {
      const response = await fetch(
        `${API_URL}/api/courses/${courseId}/lessons/${selectedLesson.id}/saved`,
        {
          method: saved ? "DELETE" : "PUT",
          credentials: "include",
          headers: getAuthHeaders(),
        },
      );
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not update saved lessons.");
      setSavedLessonIds((current) => saved
        ? current.filter((id) => id !== selectedLesson.id)
        : [...new Set([...current, selectedLesson.id])]);
    } catch (saveError) {
      setProgressError(saveError instanceof Error ? saveError.message : "Could not update saved lessons.");
    }
  };

  const markCourseComplete = async () => {
    if (!courseId || completing || completed) return;
    setCompleting(true);
    setCompletionError("");
    try {
      const response = await fetch(`${API_URL}/api/courses/${courseId}/complete`, {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not mark this course complete.");
      setCompleted(true);
    } catch (completionRequestError) {
      setCompletionError(completionRequestError instanceof Error ? completionRequestError.message : "Could not mark this course complete.");
    } finally {
      setCompleting(false);
    }
  };

  const getLevelColor = (level: string) => {
    const colors: Record<string, string> = {
      beginner: "#4CAF50",
      intermediate: "#2196F3",
      advanced: "#FF9800",
      professional: "#9C27B0"
    };
    return colors[level.toLowerCase()] || "#d4a574";
  };

  const getLevelIcon = (level: string) => {
    const icons: Record<string, string> = {
      beginner: "🌱",
      intermediate: "📊",
      advanced: "🚀",
      professional: "💎"
    };
    return icons[level.toLowerCase()] || "📚";
  };

  const selectedLessonStatus = selectedLesson
    ? lessons.find((lesson) => lesson.id === selectedLesson.id)?.progress_status ?? selectedLesson.progress_status
    : null;
  const canCompleteCourse = lessons.length > 0 && lessons.every((lesson) => lesson.progress_status === "completed");
  const isSelectedLessonSaved = selectedLesson ? savedLessonIds.includes(selectedLesson.id) : false;

  if (loading) {
    return (
      <div style={{
        padding: "40px",
        background: "#000",
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }}>
        <div style={{ color: "#d4a574", fontSize: "18px" }}>Loading course...</div>
      </div>
    );
  }

  if (!course) {
    return (
      <div style={{
        padding: "40px",
        background: "#000",
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }}>
        <div style={{ color: "#ff3b30", fontSize: "18px" }}>
          {error || "Course not found"}
          <p><a href="/dashboard?tab=My Learning">Back to My Learning</a></p>
        </div>
      </div>
    );
  }

  return (
    <div className="academy-learning-page">
      <div style={{ maxWidth: "1400px", margin: "0 auto" }}>
        {/* Header with Back Button */}
        <button
          onClick={() => {
            if (typeof window !== "undefined") {
              window.location.href = "/learning";
            }
          }}
          style={{
            padding: "8px 16px",
            background: "transparent",
            border: "2px solid #d4a574",
            borderRadius: "6px",
            color: "#d4a574",
            fontSize: "13px",
            fontWeight: "700",
            cursor: "pointer",
            marginBottom: "24px",
            transition: "all 0.3s"
          }}
        >
          ← BACK TO MY LEARNING
        </button>

        <div className="academy-player-layout">
          {/* Left Sidebar - Lessons List */}
          <aside className="academy-player-sidebar">
            {/* Course Info Card */}
            <div style={{
              background: "#0a0a0a",
              border: "2px solid #d4a574",
              borderRadius: "12px",
              padding: "20px",
              marginBottom: "24px"
            }}>
              <div style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "6px 12px",
                background: "#24533d",
                borderRadius: "20px",
                marginBottom: "12px",
                fontSize: "11px",
                fontWeight: "800",
                color: "#fff"
              }}>
                <span>{getLevelIcon(course.level)}</span>
                {course.level.toUpperCase()}
              </div>

              <h2 style={{
                fontSize: "18px",
                fontWeight: "900",
                color: "#fff",
                margin: "0 0 12px",
                lineHeight: "1.2"
              }}>
                {course.title}
              </h2>

              <p style={{
                fontSize: "13px",
                color: "#999",
                margin: "0 0 16px",
                lineHeight: "1.4"
              }}>
                {course.description}
              </p>

              <div style={{
                display: "flex",
                gap: "16px",
                paddingTop: "16px",
                borderTop: "1px solid #222"
              }}>
                <div>
                  <div style={{ fontSize: "11px", color: "#666" }}>LESSONS</div>
                  <div style={{ fontSize: "16px", fontWeight: "900", color: "#d4a574" }}>
                    {lessons.length}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "#666" }}>DURATION</div>
                  <div style={{ fontSize: "16px", fontWeight: "900", color: "#d4a574" }}>
                    {Math.floor(course.estimated_minutes / 60)}h
                  </div>
                </div>
              </div>
            </div>

            {/* Lessons List */}
            <div style={{
              background: "#0a0a0a",
              border: "2px solid #222",
              borderRadius: "12px",
              overflow: "hidden"
            }}>
              <div style={{
                padding: "16px",
                borderBottom: "1px solid #222",
                fontSize: "14px",
                fontWeight: "800",
                color: "#d4a574"
              }}>
                LESSONS ({lessons.length})
              </div>

              <div className="academy-player-modules">
                {modules.map((module) => (
                  <details className="academy-player-module" key={module.id} open>
                    <summary>
                      <strong>{module.position + 1}. {module.title}</strong>
                      <span>{lessons.filter((lesson) => lesson.module_id === module.id).length} lessons</span>
                    </summary>
                    {lessons.filter((lesson) => lesson.module_id === module.id).map((lesson) => {
                      const idx = lessons.findIndex((item) => item.id === lesson.id);
                      const isSelected = selectedLesson?.id === lesson.id;
                      return (
                        <button
                          key={lesson.id}
                          onClick={() => setSelectedLesson(lesson)}
                          aria-current={isSelected ? "true" : undefined}
                          style={{
                            width: "100%",
                            padding: "16px",
                            background: isSelected ? "rgba(212, 165, 116, 0.1)" : "transparent",
                            border: "none",
                            borderBottom: "1px solid #222",
                            borderLeft: isSelected ? "3px solid #d4a574" : "3px solid transparent",
                            color: "#fff",
                            cursor: "pointer",
                            textAlign: "left",
                            transition: "all 0.3s",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                            <div style={{
                              width: "32px",
                              height: "32px",
                              background: isSelected ? "#d4a574" : "#222",
                              borderRadius: "6px",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontWeight: "800",
                              color: isSelected ? "#000" : "#999",
                              fontSize: "12px",
                            }}>
                              {idx + 1}
                            </div>
                            <div style={{ flex: 1 }}>
                              <div style={{ fontSize: "13px", fontWeight: "700", marginBottom: "4px" }}>
                                {lesson.title}
                              </div>
                              <div style={{ fontSize: "11px", color: "#999" }}>
                                {lesson.progress_status === "completed" ? "✓ Completed" : `${lesson.estimated_minutes} min`}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </details>
                ))}
              </div>
            </div>
          </aside>

          {/* Right Content - Lesson View */}
          <main className="academy-player-content">
            {selectedLesson ? (
              <div style={{
                background: "#0a0a0a",
                border: "2px solid #222",
                borderRadius: "12px",
                padding: "32px"
              }}>
                {/* Lesson Header */}
                <div style={{ marginBottom: "24px", paddingBottom: "24px", borderBottom: "1px solid #222" }}>
                  <div style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "6px 12px",
                    background: "rgba(212, 165, 116, 0.1)",
                    border: "1px solid #d4a574",
                    borderRadius: "20px",
                    marginBottom: "12px",
                    fontSize: "11px",
                    fontWeight: "800",
                    color: "#d4a574",
                    letterSpacing: "0.5px"
                  }}>
                    📖 LESSON CONTENT
                  </div>

                  <h1 style={{
                    fontSize: "32px",
                    fontWeight: "900",
                    color: "#fff",
                    margin: "0 0 12px",
                    lineHeight: "1.2"
                  }}>
                    {selectedLesson.title}
                  </h1>

                  <div style={{
                    display: "flex",
                    gap: "20px",
                    fontSize: "14px",
                    color: "#999"
                  }}>
                    <div>⏱️ {selectedLesson.estimated_minutes} minutes</div>
                    <div>📌 Lesson {selectedLesson.position + 1}</div>
                  </div>
                  <button
                    className="academy-save-lesson"
                    type="button"
                    aria-pressed={isSelectedLessonSaved}
                    onClick={() => void toggleSavedLesson()}
                  >
                    {isSelectedLessonSaved ? "♥ Saved lesson" : "♡ Save lesson"}
                  </button>
                </div>

                {selectedLesson.materials.filter((material) => material.type === "video").map((material) => (
                  <section className="academy-video-resource" key={material.id} aria-label={material.title}>
                    <h2>{material.title}</h2>
                    {/\.(mp4|webm|ogg|m4v)(?:$|[?#])/i.test(material.url) ? (
                      <video controls preload="metadata" src={material.url}>
                        Your browser does not support video playback.
                      </video>
                    ) : (
                      <a href={material.url} target="_blank" rel="noreferrer">Open video resource</a>
                    )}
                  </section>
                ))}

                {/* Lesson Content */}
                <div style={{
                  color: "#ccc",
                  fontSize: "16px",
                  lineHeight: "1.8",
                  marginBottom: "32px",
                  whiteSpace: "pre-wrap",
                  wordWrap: "break-word"
                }}>
                  {selectedLesson.content}
                </div>

                {selectedLesson.materials.some((material) => material.type !== "video") && (
                  <section className="academy-lesson-resources" aria-labelledby="academy-resources-title">
                    <h2 id="academy-resources-title">Lesson resources</h2>
                    {selectedLesson.materials.filter((material) => material.type !== "video").map((material) => (
                      <a key={material.id} href={material.url} target="_blank" rel="noreferrer">
                        <span>{material.type.toUpperCase()} · {material.title}</span>
                        <span aria-hidden="true">↗</span>
                      </a>
                    ))}
                  </section>
                )}

                <div style={{
                  alignItems: "center",
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "12px",
                  marginBottom: "24px",
                }}>
                  <button
                    type="button"
                    onClick={() => void markLessonComplete()}
                    disabled={selectedLessonStatus === "completed" || savingLessonId === selectedLesson.id}
                    style={{
                      background: selectedLessonStatus === "completed" ? "#24533d" : "linear-gradient(135deg, #d4a574 0%, #c89d5d 100%)",
                      border: 0,
                      borderRadius: "7px",
                      color: selectedLessonStatus === "completed" ? "#fff" : "#000",
                      cursor: selectedLessonStatus === "completed" ? "default" : "pointer",
                      fontWeight: 800,
                      padding: "10px 15px",
                    }}
                  >
                    {savingLessonId === selectedLesson.id
                      ? "Saving progress…"
                      : selectedLessonStatus === "completed"
                        ? "✓ Lesson completed"
                        : "Mark lesson complete"}
                  </button>
                  {progressError && <p role="alert" style={{ color: "#ff8c82", fontSize: "13px", margin: 0 }}>{progressError}</p>}
                </div>

                {/* Navigation Buttons */}
                <div style={{
                  display: "flex",
                  gap: "16px",
                  paddingTop: "24px",
                  borderTop: "1px solid #222"
                }}>
                  <button
                    onClick={() => {
                      const idx = lessons.findIndex(l => l.id === selectedLesson.id);
                      if (idx > 0) {
                        setSelectedLesson(lessons[idx - 1]);
                      }
                    }}
                    disabled={lessons.findIndex(l => l.id === selectedLesson.id) === 0}
                    style={{
                      flex: 1,
                      padding: "14px",
                      background: lessons.findIndex(l => l.id === selectedLesson.id) === 0 ? "#222" : "transparent",
                      border: "2px solid #d4a574",
                      borderRadius: "8px",
                      color: lessons.findIndex(l => l.id === selectedLesson.id) === 0 ? "#666" : "#d4a574",
                      fontSize: "14px",
                      fontWeight: "800",
                      cursor: lessons.findIndex(l => l.id === selectedLesson.id) === 0 ? "not-allowed" : "pointer",
                      transition: "all 0.3s"
                    }}
                  >
                    ← PREVIOUS LESSON
                  </button>

                  <button
                    onClick={() => {
                      const idx = lessons.findIndex(l => l.id === selectedLesson.id);
                      if (idx < lessons.length - 1) {
                        setSelectedLesson(lessons[idx + 1]);
                      }
                    }}
                    disabled={lessons.findIndex(l => l.id === selectedLesson.id) === lessons.length - 1}
                    style={{
                      flex: 1,
                      padding: "14px",
                      background: lessons.findIndex(l => l.id === selectedLesson.id) === lessons.length - 1
                        ? "#222"
                        : "linear-gradient(135deg, #d4a574 0%, #c89d5d 100%)",
                      border: lessons.findIndex(l => l.id === selectedLesson.id) === lessons.length - 1
                        ? "2px solid #666"
                        : "none",
                      borderRadius: "8px",
                      color: lessons.findIndex(l => l.id === selectedLesson.id) === lessons.length - 1 ? "#666" : "#000",
                      fontSize: "14px",
                      fontWeight: "800",
                      cursor: lessons.findIndex(l => l.id === selectedLesson.id) === lessons.length - 1 ? "not-allowed" : "pointer",
                      transition: "all 0.3s"
                    }}
                  >
                    NEXT LESSON →
                  </button>
                </div>

                {/* Course completion */}
                {lessons.findIndex(l => l.id === selectedLesson.id) === lessons.length - 1 && (
                  <div style={{
                    marginTop: "32px",
                    padding: "20px",
                    background: "rgba(76, 175, 80, 0.1)",
                    border: "2px solid #4CAF50",
                    borderRadius: "8px",
                    color: "#4CAF50",
                    textAlign: "center",
                    fontWeight: "700"
                  }}>
                    {completed ? (
                      "✅ Course completed. You can revisit these lessons any time."
                    ) : (
                      <>
                        <div>{canCompleteCourse ? "✅ All lessons are complete." : "Finish every lesson to complete this course."}</div>
                        <button
                          type="button"
                          onClick={() => void markCourseComplete()}
                          disabled={completing || !canCompleteCourse}
                          style={{
                            background: "linear-gradient(135deg, #d4a574 0%, #c89d5d 100%)",
                            border: 0,
                            borderRadius: "7px",
                            color: "#000",
                            cursor: completing ? "wait" : "pointer",
                            fontWeight: 800,
                            marginTop: "12px",
                            padding: "10px 15px",
                          }}
                        >
                          {completing ? "Saving…" : canCompleteCourse ? "Mark course complete" : "Complete all lessons first"}
                        </button>
                      </>
                    )}
                    {completionError && <p role="alert">{completionError}</p>}
                  </div>
                )}
              </div>
            ) : (
              <div style={{
                padding: "60px",
                background: "#0a0a0a",
                border: "2px solid #222",
                borderRadius: "12px",
                textAlign: "center",
                color: "#999"
              }}>
                <div style={{ fontSize: "24px", marginBottom: "12px" }}>📖</div>
                <div>Select a lesson to start learning</div>
              </div>
            )}
          </main>
        </div>
        <CourseAssessments courseId={course.id} />
      </div>
    </div>
  );
}
