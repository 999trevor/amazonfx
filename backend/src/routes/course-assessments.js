import { Router } from "express";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { pool } from "../db.js";

const router = Router();
const answerSchema = z.object({
  question_id: z.number().int().positive(),
  selected_option_id: z.number().int().positive(),
});

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function hasActiveEnrollment(executor, userId, courseId) {
  const [[enrollment]] = await executor.execute(
    `SELECT ce.user_id
     FROM course_enrollments ce
     JOIN courses c ON c.id = ce.course_id
     WHERE ce.user_id = ? AND ce.course_id = ?
       AND ce.enrollment_status = 'active'
       AND ce.payment_status IN ('free', 'completed')
       AND c.status = 'published'`,
    [userId, courseId],
  );
  return Boolean(enrollment);
}

async function loadQuizQuestions(executor, quizId) {
  const [rows] = await executor.execute(
    `SELECT qq.id, qq.question_text, qq.question_type, qq.position, qq.points,
            (SELECT COUNT(*) FROM quiz_options qoc
             WHERE qoc.question_id = qq.id AND qoc.is_correct = TRUE) AS correct_option_count,
            qo.id AS option_id, qo.option_text, qo.position AS option_position
     FROM quiz_questions qq
     LEFT JOIN quiz_options qo ON qo.question_id = qq.id
     WHERE qq.quiz_id = ?
     ORDER BY qq.position, qq.id, qo.position, qo.id`,
    [quizId],
  );
  const questionMap = new Map();
  for (const row of rows) {
    if (!questionMap.has(row.id)) {
      questionMap.set(row.id, {
        id: row.id,
        question_text: row.question_text,
        question_type: row.question_type,
        position: row.position,
        points: row.points,
        correct_option_count: Number(row.correct_option_count),
        options: [],
      });
    }
    if (row.option_id != null) {
      questionMap.get(row.id).options.push({
        id: row.option_id,
        option_text: row.option_text,
        position: row.option_position,
      });
    }
  }
  return [...questionMap.values()];
}

function unsupportedReason(questions) {
  if (questions.length === 0) return "This quiz does not have any questions yet.";
  if (questions.some((question) => !["multiple_choice", "true_false"].includes(question.question_type))) {
    return "This quiz includes written questions and is not available for automatic scoring.";
  }
  if (questions.some((question) => question.options.length < 2)) {
    return "This quiz has a question without enough answer options.";
  }
  if (questions.some((question) => question.correct_option_count !== 1)) {
    return "This quiz has an objective question without exactly one correct answer.";
  }
  return null;
}

async function getElapsedSeconds(executor, attemptId) {
  const [[row]] = await executor.execute(
    `SELECT TIMESTAMPDIFF(SECOND, started_at, UTC_TIMESTAMP()) AS elapsed_seconds
     FROM quiz_attempts WHERE id = ?`,
    [attemptId],
  );
  return Number(row?.elapsed_seconds ?? 0);
}

async function canContinueAttempt(executor, attemptId, timeLimitMinutes) {
  if (!timeLimitMinutes) return true;
  return (await getElapsedSeconds(executor, attemptId)) <= Number(timeLimitMinutes) * 60 + 30;
}

router.get("/:courseId/quizzes", requireUser, async (req, res, next) => {
  const courseId = parseId(req.params.courseId);
  if (!courseId) {
    res.status(400).json({ error: "A valid course ID is required." });
    return;
  }

  try {
    if (!(await hasActiveEnrollment(pool, req.user.id, courseId))) {
      res.status(403).json({ error: "An active enrollment is required to view course quizzes." });
      return;
    }
    const [quizzes] = await pool.execute(
      `SELECT q.id, q.title, q.description, q.passing_score, q.attempts_allowed,
              q.time_limit_minutes, q.lesson_id,
              (SELECT COUNT(*) FROM quiz_questions qq WHERE qq.quiz_id = q.id) AS question_count,
              (SELECT COUNT(*) FROM quiz_questions qq
               WHERE qq.quiz_id = q.id AND qq.question_type IN ('short_answer', 'essay')) AS written_question_count,
              (SELECT COUNT(*) FROM quiz_questions qq
               WHERE qq.quiz_id = q.id AND qq.question_type IN ('multiple_choice', 'true_false')
                 AND (
                   (SELECT COUNT(*) FROM quiz_options qo WHERE qo.question_id = qq.id) < 2
                   OR (SELECT COUNT(*) FROM quiz_options qo
                       WHERE qo.question_id = qq.id AND qo.is_correct = TRUE) <> 1
                 )) AS invalid_question_count,
              (SELECT COUNT(*) FROM quiz_attempts qa
               WHERE qa.quiz_id = q.id AND qa.user_id = ?
                 AND qa.status IN ('in_progress', 'completed', 'abandoned')) AS attempts_used,
              (SELECT qa.id FROM quiz_attempts qa
               WHERE qa.quiz_id = q.id AND qa.user_id = ? AND qa.status = 'in_progress'
               ORDER BY qa.started_at DESC, qa.id DESC LIMIT 1) AS active_attempt_id
       FROM quizzes q
       WHERE q.course_id = ?
       ORDER BY q.id`,
      [req.user.id, req.user.id, courseId],
    );
    res.json({
      quizzes: quizzes.map((quiz) => ({
        ...quiz,
        question_count: Number(quiz.question_count),
        written_question_count: Number(quiz.written_question_count),
        invalid_question_count: Number(quiz.invalid_question_count),
        attempts_used: Number(quiz.attempts_used),
        attempts_remaining: quiz.attempts_allowed == null || Number(quiz.attempts_allowed) < 0
          ? null
          : Math.max(0, Number(quiz.attempts_allowed) - Number(quiz.attempts_used)),
      })),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/:courseId/quizzes/:quizId", requireUser, async (req, res, next) => {
  const courseId = parseId(req.params.courseId);
  const quizId = parseId(req.params.quizId);
  if (!courseId || !quizId) {
    res.status(400).json({ error: "Valid course and quiz IDs are required." });
    return;
  }

  try {
    if (!(await hasActiveEnrollment(pool, req.user.id, courseId))) {
      res.status(403).json({ error: "An active enrollment is required to view this quiz." });
      return;
    }
    const [[quiz]] = await pool.execute(
      `SELECT id, course_id, title, description, passing_score, attempts_allowed, time_limit_minutes
       FROM quizzes WHERE id = ? AND course_id = ?`,
      [quizId, courseId],
    );
    if (!quiz) {
      res.status(404).json({ error: "Quiz not found in this course." });
      return;
    }

    const questions = await loadQuizQuestions(pool, quizId);
    res.json({
      quiz,
      questions: questions.map(({ correct_option_count: _correctOptionCount, ...question }) => question),
      unsupported_reason: unsupportedReason(questions),
    });
  } catch (error) {
    next(error);
  }
});

router.post("/:courseId/quizzes/:quizId/attempts", requireUser, async (req, res, next) => {
  const courseId = parseId(req.params.courseId);
  const quizId = parseId(req.params.quizId);
  if (!courseId || !quizId) {
    res.status(400).json({ error: "Valid course and quiz IDs are required." });
    return;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (!(await hasActiveEnrollment(connection, req.user.id, courseId))) {
      await connection.rollback();
      res.status(403).json({ error: "An active enrollment is required to take this quiz." });
      return;
    }
    const [[quiz]] = await connection.execute(
      `SELECT q.id, q.attempts_allowed, q.time_limit_minutes
       FROM quizzes q JOIN courses c ON c.id = q.course_id
       WHERE q.id = ? AND q.course_id = ? AND c.status = 'published'
       FOR UPDATE`,
      [quizId, courseId],
    );
    if (!quiz) {
      await connection.rollback();
      res.status(404).json({ error: "Quiz not found in this course." });
      return;
    }
    const questions = await loadQuizQuestions(connection, quizId);
    const reason = unsupportedReason(questions);
    if (reason) {
      await connection.rollback();
      res.status(409).json({ error: reason });
      return;
    }

    const [[activeAttempt]] = await connection.execute(
      `SELECT id FROM quiz_attempts
       WHERE quiz_id = ? AND user_id = ? AND status = 'in_progress'
       ORDER BY started_at DESC, id DESC LIMIT 1 FOR UPDATE`,
      [quizId, req.user.id],
    );
    let activeAttemptId = activeAttempt?.id ?? null;
    if (activeAttemptId && !(await canContinueAttempt(connection, activeAttemptId, quiz.time_limit_minutes))) {
      await connection.execute(
        "UPDATE quiz_attempts SET status = 'abandoned' WHERE id = ? AND user_id = ?",
        [activeAttemptId, req.user.id],
      );
      activeAttemptId = null;
    }

    if (!activeAttemptId) {
      const [[attemptCount]] = await connection.execute(
        `SELECT COUNT(*) AS total FROM quiz_attempts
         WHERE quiz_id = ? AND user_id = ?
           AND status IN ('in_progress', 'completed', 'abandoned')`,
        [quizId, req.user.id],
      );
      const attemptsAllowed = quiz.attempts_allowed == null ? -1 : Number(quiz.attempts_allowed);
      if (attemptsAllowed >= 0 && Number(attemptCount.total) >= attemptsAllowed) {
        await connection.rollback();
        res.status(409).json({ error: "You have used all allowed attempts for this quiz." });
        return;
      }
      const [result] = await connection.execute(
        `INSERT INTO quiz_attempts (quiz_id, user_id, started_at, status)
         VALUES (?, ?, UTC_TIMESTAMP(), 'in_progress')`,
        [quizId, req.user.id],
      );
      activeAttemptId = result.insertId;
    }

    const [savedAnswers] = await connection.execute(
      "SELECT question_id, selected_option_id FROM quiz_answers WHERE attempt_id = ?",
      [activeAttemptId],
    );
    const [[attempt]] = await connection.execute(
      "SELECT started_at FROM quiz_attempts WHERE id = ? AND user_id = ?",
      [activeAttemptId, req.user.id],
    );
    await connection.commit();
    res.status(201).json({
      attempt: {
        id: activeAttemptId,
        started_at: attempt.started_at,
        expires_at: quiz.time_limit_minutes
          ? new Date(
              (Number.isNaN(new Date(attempt.started_at).getTime())
                ? Date.now()
                : new Date(attempt.started_at).getTime()) + Number(quiz.time_limit_minutes) * 60_000,
            ).toISOString()
          : null,
      },
      answers: savedAnswers.map((answer) => ({
        question_id: answer.question_id,
        selected_option_id: answer.selected_option_id,
      })),
    });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

router.put("/:courseId/quizzes/:quizId/attempts/:attemptId/answers", requireUser, async (req, res, next) => {
  const courseId = parseId(req.params.courseId);
  const quizId = parseId(req.params.quizId);
  const attemptId = parseId(req.params.attemptId);
  const parsed = answerSchema.safeParse(req.body);
  if (!courseId || !quizId || !attemptId || !parsed.success) {
    res.status(400).json({ error: "Valid quiz, attempt, question, and option IDs are required." });
    return;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (!(await hasActiveEnrollment(connection, req.user.id, courseId))) {
      await connection.rollback();
      res.status(403).json({ error: "An active enrollment is required to save quiz answers." });
      return;
    }
    const [[quiz]] = await connection.execute(
      `SELECT q.time_limit_minutes FROM quizzes q
       JOIN courses c ON c.id = q.course_id
       WHERE q.id = ? AND q.course_id = ? AND c.status = 'published'`,
      [quizId, courseId],
    );
    if (!quiz) {
      await connection.rollback();
      res.status(404).json({ error: "Quiz not found in this course." });
      return;
    }
    const [[attempt]] = await connection.execute(
      `SELECT id FROM quiz_attempts
       WHERE id = ? AND quiz_id = ? AND user_id = ? AND status = 'in_progress'
       FOR UPDATE`,
      [attemptId, quizId, req.user.id],
    );
    if (!attempt) {
      await connection.rollback();
      res.status(404).json({ error: "Active quiz attempt not found." });
      return;
    }
    if (!(await canContinueAttempt(connection, attemptId, quiz.time_limit_minutes))) {
      await connection.rollback();
      res.status(409).json({ error: "The time limit has expired. Submit any saved answers if they are still available." });
      return;
    }
    const [[question]] = await connection.execute(
      `SELECT id FROM quiz_questions
       WHERE id = ? AND quiz_id = ? AND question_type IN ('multiple_choice', 'true_false')`,
      [parsed.data.question_id, quizId],
    );
    if (!question) {
      await connection.rollback();
      res.status(400).json({ error: "This objective question is not part of the quiz." });
      return;
    }
    const [[option]] = await connection.execute(
      `SELECT id FROM quiz_options
       WHERE id = ? AND question_id = ?`,
      [parsed.data.selected_option_id, parsed.data.question_id],
    );
    if (!option) {
      await connection.rollback();
      res.status(400).json({ error: "The selected option does not belong to this question." });
      return;
    }
    const [[existingAnswer]] = await connection.execute(
      "SELECT id FROM quiz_answers WHERE attempt_id = ? AND question_id = ? FOR UPDATE",
      [attemptId, parsed.data.question_id],
    );
    if (existingAnswer) {
      await connection.execute(
        `UPDATE quiz_answers SET selected_option_id = ?, is_correct = NULL, points_earned = NULL
         WHERE id = ? AND attempt_id = ?`,
        [parsed.data.selected_option_id, existingAnswer.id, attemptId],
      );
    } else {
      await connection.execute(
        `INSERT INTO quiz_answers (attempt_id, question_id, selected_option_id)
         VALUES (?, ?, ?)`,
        [attemptId, parsed.data.question_id, parsed.data.selected_option_id],
      );
    }
    await connection.commit();
    res.json({ success: true, saved: true });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

router.post("/:courseId/quizzes/:quizId/attempts/:attemptId/submit", requireUser, async (req, res, next) => {
  const courseId = parseId(req.params.courseId);
  const quizId = parseId(req.params.quizId);
  const attemptId = parseId(req.params.attemptId);
  if (!courseId || !quizId || !attemptId) {
    res.status(400).json({ error: "Valid quiz and attempt IDs are required." });
    return;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (!(await hasActiveEnrollment(connection, req.user.id, courseId))) {
      await connection.rollback();
      res.status(403).json({ error: "An active enrollment is required to submit this quiz." });
      return;
    }
    const [[quiz]] = await connection.execute(
      `SELECT q.id, q.passing_score, q.time_limit_minutes
       FROM quizzes q JOIN courses c ON c.id = q.course_id
       WHERE q.id = ? AND q.course_id = ? AND c.status = 'published'
       FOR UPDATE`,
      [quizId, courseId],
    );
    if (!quiz) {
      await connection.rollback();
      res.status(404).json({ error: "Quiz not found in this course." });
      return;
    }
    const [[attempt]] = await connection.execute(
      `SELECT id FROM quiz_attempts
       WHERE id = ? AND quiz_id = ? AND user_id = ? AND status = 'in_progress'
       FOR UPDATE`,
      [attemptId, quizId, req.user.id],
    );
    if (!attempt) {
      await connection.rollback();
      res.status(404).json({ error: "Active quiz attempt not found." });
      return;
    }
    if (!(await canContinueAttempt(connection, attemptId, quiz.time_limit_minutes))) {
      await connection.execute(
        "UPDATE quiz_attempts SET status = 'abandoned' WHERE id = ? AND user_id = ?",
        [attemptId, req.user.id],
      );
      await connection.commit();
      res.status(409).json({ error: "The time limit expired before this quiz was submitted." });
      return;
    }

    const questions = await loadQuizQuestions(connection, quizId);
    const reason = unsupportedReason(questions);
    if (reason) {
      await connection.rollback();
      res.status(409).json({ error: reason });
      return;
    }
    const [answers] = await connection.execute(
      `SELECT qa.question_id, qo.is_correct, qq.points
       FROM quiz_answers qa
       JOIN quiz_questions qq ON qq.id = qa.question_id AND qq.quiz_id = ?
       JOIN quiz_options qo ON qo.id = qa.selected_option_id AND qo.question_id = qq.id
       WHERE qa.attempt_id = ?`,
      [quizId, attemptId],
    );
    if (answers.length !== questions.length) {
      await connection.rollback();
      res.status(400).json({ error: "Answer every question before submitting." });
      return;
    }

    const answerByQuestion = new Map(answers.map((answer) => [Number(answer.question_id), answer]));
    let score = 0;
    let totalPoints = 0;
    const gradedAnswers = [];
    for (const question of questions) {
      const answer = answerByQuestion.get(Number(question.id));
      if (!answer) {
        await connection.rollback();
        res.status(400).json({ error: "Answer every question before submitting." });
        return;
      }
      const correct = Boolean(answer.is_correct);
      const pointsEarned = correct ? Number(answer.points) : 0;
      score += pointsEarned;
      totalPoints += Number(answer.points);
      gradedAnswers.push({
        question_id: Number(question.id),
        is_correct: correct,
        points_earned: pointsEarned,
      });
    }
    const percentage = totalPoints > 0 ? Math.round((score / totalPoints) * 10_000) / 100 : 0;
    for (const answer of gradedAnswers) {
      await connection.execute(
        `UPDATE quiz_answers SET is_correct = ?, points_earned = ?
         WHERE attempt_id = ? AND question_id = ?`,
        [answer.is_correct, answer.points_earned, attemptId, answer.question_id],
      );
    }
    await connection.execute(
      `UPDATE quiz_attempts
       SET score = ?, percentage = ?, status = 'completed', completed_at = UTC_TIMESTAMP()
       WHERE id = ? AND quiz_id = ? AND user_id = ?`,
      [score, percentage, attemptId, quizId, req.user.id],
    );
    await connection.commit();
    res.json({
      success: true,
      result: {
        score,
        total_points: totalPoints,
        percentage,
        passed: percentage >= Number(quiz.passing_score),
        answers: gradedAnswers,
      },
    });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

export default router;
