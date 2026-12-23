import { useCallback, useEffect, useState } from "react";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";

interface QuizSummary {
  id: number;
  title: string;
  description: string | null;
  passing_score: number;
  attempts_allowed: number;
  time_limit_minutes: number | null;
  question_count: number;
  written_question_count: number;
  invalid_question_count: number;
  attempts_used: number;
  attempts_remaining: number | null;
  active_attempt_id: number | null;
}

interface QuizOption {
  id: number;
  option_text: string;
}

interface QuizQuestion {
  id: number;
  question_text: string;
  question_type: "multiple_choice" | "true_false" | "short_answer" | "essay";
  points: number;
  options: QuizOption[];
}

interface QuizResult {
  score: number;
  total_points: number;
  percentage: number;
  passed: boolean;
  answers: Array<{ question_id: number; is_correct: boolean; points_earned: number }>;
}

interface QuizAttempt {
  id: number;
  expires_at: string | null;
}

export function CourseAssessments({ courseId }: { courseId: number }) {
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [activeQuiz, setActiveQuiz] = useState<QuizSummary | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [savingQuestionIds, setSavingQuestionIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadQuizzes = useCallback(async () => {
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/courses/${courseId}/quizzes`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const data = await response.json() as { quizzes?: QuizSummary[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not load course assessments.");
      setQuizzes(data.quizzes ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load course assessments.");
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    void loadQuizzes();
  }, [loadQuizzes]);

  useEffect(() => {
    if (!attempt?.expires_at) {
      setSecondsRemaining(null);
      return;
    }
    const updateTime = () => {
      setSecondsRemaining(Math.max(0, Math.ceil((Date.parse(attempt.expires_at!) - Date.now()) / 1000)));
    };
    updateTime();
    const timer = window.setInterval(updateTime, 1000);
    return () => window.clearInterval(timer);
  }, [attempt?.expires_at]);

  const startQuiz = async (quiz: QuizSummary) => {
    setStarting(true);
    setError("");
    try {
      const detailResponse = await fetch(`${API_URL}/api/courses/${courseId}/quizzes/${quiz.id}`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const detail = await detailResponse.json() as {
        quiz?: QuizSummary;
        questions?: QuizQuestion[];
        unsupported_reason?: string | null;
        error?: string;
      };
      if (!detailResponse.ok) throw new Error(detail.error ?? "Could not load this quiz.");
      if (detail.unsupported_reason) throw new Error(detail.unsupported_reason);

      const response = await fetch(`${API_URL}/api/courses/${courseId}/quizzes/${quiz.id}/attempts`, {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const data = await response.json() as {
        attempt?: QuizAttempt;
        answers?: Array<{ question_id: number; selected_option_id: number }>;
        error?: string;
      };
      if (!response.ok || !data.attempt) throw new Error(data.error ?? "Could not start this quiz.");
      setActiveQuiz(quiz);
      setQuestions(detail.questions ?? []);
      setAttempt(data.attempt);
      setAnswers(Object.fromEntries((data.answers ?? []).map((answer) => [answer.question_id, answer.selected_option_id])));
      setResult(null);
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : "Could not start this quiz.");
    } finally {
      setStarting(false);
    }
  };

  const saveAnswer = async (questionId: number, optionId: number) => {
    if (!activeQuiz || !attempt || savingQuestionIds.includes(questionId) || secondsRemaining === 0) return;
    const previousOptionId = answers[questionId];
    setAnswers((current) => ({ ...current, [questionId]: optionId }));
    setSavingQuestionIds((current) => [...current, questionId]);
    setError("");
    try {
      const response = await fetch(
        `${API_URL}/api/courses/${courseId}/quizzes/${activeQuiz.id}/attempts/${attempt.id}/answers`,
        {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          body: JSON.stringify({ question_id: questionId, selected_option_id: optionId }),
        },
      );
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not save your answer.");
    } catch (saveError) {
      setAnswers((current) => {
        if (previousOptionId === undefined) {
          const next = { ...current };
          delete next[questionId];
          return next;
        }
        return { ...current, [questionId]: previousOptionId };
      });
      setError(saveError instanceof Error ? saveError.message : "Could not save your answer.");
    } finally {
      setSavingQuestionIds((current) => current.filter((id) => id !== questionId));
    }
  };

  const submitQuiz = async () => {
    if (!activeQuiz || !attempt || submitting || savingQuestionIds.length > 0) return;
    if (questions.some((question) => !answers[question.id])) {
      setError("Answer every question before submitting.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch(
        `${API_URL}/api/courses/${courseId}/quizzes/${activeQuiz.id}/attempts/${attempt.id}/submit`,
        {
          method: "POST",
          credentials: "include",
          headers: getAuthHeaders(),
        },
      );
      const data = await response.json() as { result?: QuizResult; error?: string };
      if (!response.ok || !data.result) throw new Error(data.error ?? "Could not submit this quiz.");
      setResult(data.result);
      setAttempt(null);
      await loadQuizzes();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not submit this quiz.");
    } finally {
      setSubmitting(false);
    }
  };

  const closeQuiz = () => {
    setActiveQuiz(null);
    setQuestions([]);
    setAttempt(null);
    setResult(null);
    setAnswers({});
    setError("");
    void loadQuizzes();
  };

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;
    return `${minutes}:${String(remaining).padStart(2, "0")}`;
  };

  return (
    <section className="academy-assessments" aria-labelledby="academy-assessments-title">
      <header className="academy-assessments-heading">
        <div>
          <span className="academy-kicker">CHECK YOUR UNDERSTANDING</span>
          <h2 id="academy-assessments-title">Quizzes & assessments</h2>
        </div>
        {activeQuiz && (
          <button type="button" className="academy-assessment-back" onClick={closeQuiz}>
            Back to assessments
          </button>
        )}
      </header>

      {error && <p className="academy-assessment-error" role="alert">{error}</p>}
      {loading ? (
        <p className="academy-empty" role="status">Loading assessments…</p>
      ) : activeQuiz ? (
        <div className="academy-assessment-workspace">
          <div className="academy-assessment-title-row">
            <div><h3>{activeQuiz.title}</h3><p>{activeQuiz.description}</p></div>
            {attempt?.expires_at && secondsRemaining !== null && (
              <span className={secondsRemaining === 0 ? "academy-assessment-timer expired" : "academy-assessment-timer"}>
                {secondsRemaining === 0 ? "Time is up" : formatTime(secondsRemaining)}
              </span>
            )}
          </div>
          {result ? (
            <div className={result.passed ? "academy-assessment-result passed" : "academy-assessment-result"}>
              <strong>{result.passed ? "Quiz passed" : "Keep practicing"}</strong>
              <span>{result.percentage}% · {result.score} / {result.total_points} points</span>
              <p>{result.passed ? "You met the passing score." : `Passing score: ${activeQuiz.passing_score}%.`}</p>
              <div className="academy-assessment-review">
                {questions.map((question) => {
                  const graded = result.answers.find((answer) => answer.question_id === question.id);
                  return (
                    <p key={question.id}>
                      <span>{question.question_text}</span>
                      <strong>{graded?.is_correct ? "Correct" : "Review"} · {graded?.points_earned ?? 0} pts</strong>
                    </p>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              {questions.map((question, index) => (
                <fieldset className="academy-assessment-question" key={question.id} disabled={secondsRemaining === 0}>
                  <legend><span>{index + 1}.</span> {question.question_text}<small>{question.points} pt{question.points === 1 ? "" : "s"}</small></legend>
                  <div className="academy-assessment-options">
                    {question.options.map((option) => (
                      <label key={option.id}>
                        <input
                          type="radio"
                          name={`quiz-${activeQuiz.id}-question-${question.id}`}
                          checked={answers[question.id] === option.id}
                          disabled={savingQuestionIds.includes(question.id) || secondsRemaining === 0}
                          onChange={() => void saveAnswer(question.id, option.id)}
                        />
                        <span>{option.option_text}</span>
                      </label>
                    ))}
                  </div>
                  {savingQuestionIds.includes(question.id) && <small className="academy-answer-saving">Saving answer…</small>}
                </fieldset>
              ))}
              {secondsRemaining === 0 && (
                <p className="academy-assessment-timeout" role="status">Time is up. Submit your saved answers now.</p>
              )}
              <button
                type="button"
                className="academy-button"
                disabled={submitting || savingQuestionIds.length > 0}
                onClick={() => void submitQuiz()}
              >
                {submitting ? "Submitting…" : "Submit quiz"}
              </button>
            </>
          )}
        </div>
      ) : quizzes.length === 0 ? (
        <p className="academy-empty">There are no assessments available for this course yet.</p>
      ) : (
        <div className="academy-assessment-list">
          {quizzes.map((quiz) => {
            const unavailable = quiz.written_question_count > 0
              || quiz.question_count === 0
              || quiz.invalid_question_count > 0;
            const noAttemptsLeft = quiz.attempts_remaining === 0 && !quiz.active_attempt_id;
            const unavailableReason = quiz.written_question_count > 0
              ? "Written questions need instructor grading and are not enabled for online scoring."
              : quiz.question_count === 0
                ? "This quiz does not have any questions yet."
                : quiz.invalid_question_count > 0
                  ? "Some objective questions need answer options and one correct answer."
                  : "";
            return (
              <article className="academy-assessment-card" key={quiz.id}>
                <div>
                  <h3>{quiz.title}</h3>
                  {quiz.description && <p>{quiz.description}</p>}
                  <small>
                    {quiz.question_count} questions · Pass {quiz.passing_score}%
                    {quiz.time_limit_minutes ? ` · ${quiz.time_limit_minutes} min` : ""}
                    {quiz.attempts_remaining === null
                      ? ` · ${quiz.attempts_used} attempts`
                      : ` · ${quiz.attempts_remaining} attempt${quiz.attempts_remaining === 1 ? "" : "s"} left`}
                  </small>
                  {unavailable && <small className="academy-assessment-note">{unavailableReason}</small>}
                </div>
                <button
                  type="button"
                  className="academy-button"
                  disabled={starting || unavailable || noAttemptsLeft}
                  onClick={() => void startQuiz(quiz)}
                >
                  {starting ? "Loading…" : quiz.active_attempt_id ? "Resume quiz" : noAttemptsLeft ? "No attempts left" : unavailable ? "Unavailable" : "Take quiz"}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
