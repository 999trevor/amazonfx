-- Course Management & Enrollment System Migration
-- Adds comprehensive course, lesson, assessment, and enrollment tracking

USE amazonfx;

-- Enhanced Courses table (add new columns)
ALTER TABLE courses ADD COLUMN IF NOT EXISTS instructor_id BIGINT UNSIGNED,
  ADD COLUMN IF NOT EXISTS category VARCHAR(100),
  ADD COLUMN IF NOT EXISTS thumbnail_url VARCHAR(500),
  ADD COLUMN IF NOT EXISTS requirements TEXT,
  ADD COLUMN IF NOT EXISTS learning_outcomes TEXT,
  ADD COLUMN IF NOT EXISTS lessons_count INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS students_enrolled INT DEFAULT 0,
  ADD CONSTRAINT fk_courses_instructor FOREIGN KEY (instructor_id)
    REFERENCES users (id) ON DELETE SET NULL;

-- Course Materials for lessons
CREATE TABLE IF NOT EXISTS course_materials (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  lesson_id BIGINT UNSIGNED NOT NULL,
  type ENUM('video', 'pdf', 'image', 'document', 'link') NOT NULL,
  title VARCHAR(255) NOT NULL,
  url VARCHAR(1000) NOT NULL,
  size_mb DECIMAL(10, 2),
  position SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_materials_lesson (lesson_id),
  CONSTRAINT fk_materials_lesson FOREIGN KEY (lesson_id)
    REFERENCES lessons (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Quizzes
CREATE TABLE IF NOT EXISTS quizzes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  course_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  passing_score SMALLINT UNSIGNED DEFAULT 70,
  attempts_allowed SMALLINT SIGNED DEFAULT -1,
  time_limit_minutes SMALLINT UNSIGNED,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_quizzes_course (course_id),
  KEY idx_quizzes_lesson (lesson_id),
  CONSTRAINT fk_quizzes_course FOREIGN KEY (course_id)
    REFERENCES courses (id) ON DELETE CASCADE,
  CONSTRAINT fk_quizzes_lesson FOREIGN KEY (lesson_id)
    REFERENCES lessons (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Quiz Questions
CREATE TABLE IF NOT EXISTS quiz_questions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  quiz_id BIGINT UNSIGNED NOT NULL,
  question_text TEXT NOT NULL,
  question_type ENUM('multiple_choice', 'true_false', 'short_answer', 'essay') NOT NULL,
  position SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  points SMALLINT UNSIGNED DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_questions_quiz (quiz_id),
  CONSTRAINT fk_questions_quiz FOREIGN KEY (quiz_id)
    REFERENCES quizzes (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Quiz Options (for multiple choice questions)
CREATE TABLE IF NOT EXISTS quiz_options (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  question_id BIGINT UNSIGNED NOT NULL,
  option_text TEXT NOT NULL,
  is_correct BOOLEAN DEFAULT FALSE,
  position SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_options_question (question_id),
  CONSTRAINT fk_options_question FOREIGN KEY (question_id)
    REFERENCES quiz_questions (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Quiz Attempts (student taking a quiz)
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  quiz_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  started_at DATETIME NOT NULL,
  completed_at DATETIME,
  score SMALLINT UNSIGNED,
  percentage DECIMAL(5, 2),
  status ENUM('in_progress', 'completed', 'abandoned') DEFAULT 'in_progress',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_attempts_quiz (quiz_id),
  KEY idx_attempts_user (user_id),
  KEY idx_attempts_status (status),
  CONSTRAINT fk_attempts_quiz FOREIGN KEY (quiz_id)
    REFERENCES quizzes (id) ON DELETE CASCADE,
  CONSTRAINT fk_attempts_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Quiz Answers (individual question answers)
CREATE TABLE IF NOT EXISTS quiz_answers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  attempt_id BIGINT UNSIGNED NOT NULL,
  question_id BIGINT UNSIGNED NOT NULL,
  answer_text TEXT,
  selected_option_id BIGINT UNSIGNED,
  is_correct BOOLEAN,
  points_earned SMALLINT UNSIGNED,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_answers_attempt (attempt_id),
  KEY idx_answers_question (question_id),
  CONSTRAINT fk_answers_attempt FOREIGN KEY (attempt_id)
    REFERENCES quiz_attempts (id) ON DELETE CASCADE,
  CONSTRAINT fk_answers_question FOREIGN KEY (question_id)
    REFERENCES quiz_questions (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Assignments
CREATE TABLE IF NOT EXISTS assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  course_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  due_date DATETIME NOT NULL,
  max_score SMALLINT UNSIGNED DEFAULT 100,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_assignments_course (course_id),
  KEY idx_assignments_lesson (lesson_id),
  KEY idx_assignments_due (due_date),
  CONSTRAINT fk_assignments_course FOREIGN KEY (course_id)
    REFERENCES courses (id) ON DELETE CASCADE,
  CONSTRAINT fk_assignments_lesson FOREIGN KEY (lesson_id)
    REFERENCES lessons (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Student Submissions
CREATE TABLE IF NOT EXISTS student_submissions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  assignment_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  submission_text MEDIUMTEXT,
  submission_file_url VARCHAR(1000),
  submitted_at DATETIME NOT NULL,
  score SMALLINT UNSIGNED,
  feedback TEXT,
  graded_at DATETIME,
  graded_by BIGINT UNSIGNED,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_submissions_assignment (assignment_id),
  KEY idx_submissions_user (user_id),
  KEY idx_submissions_graded (graded_by),
  UNIQUE KEY uq_submission_per_assignment (assignment_id, user_id),
  CONSTRAINT fk_submissions_assignment FOREIGN KEY (assignment_id)
    REFERENCES assignments (id) ON DELETE CASCADE,
  CONSTRAINT fk_submissions_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_submissions_graded_by FOREIGN KEY (graded_by)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Student Progress (detailed lesson-level tracking)
CREATE TABLE IF NOT EXISTS student_progress (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED NOT NULL,
  status ENUM('not_started', 'in_progress', 'completed') DEFAULT 'not_started',
  completed_at DATETIME,
  time_spent_minutes INT DEFAULT 0,
  last_accessed_at DATETIME,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_progress_user_course_lesson (user_id, course_id, lesson_id),
  KEY idx_progress_user (user_id),
  KEY idx_progress_course (course_id),
  KEY idx_progress_status (status),
  CONSTRAINT fk_progress_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_progress_course FOREIGN KEY (course_id)
    REFERENCES courses (id) ON DELETE CASCADE,
  CONSTRAINT fk_progress_lesson FOREIGN KEY (lesson_id)
    REFERENCES lessons (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Certificates
CREATE TABLE IF NOT EXISTS certificates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED NOT NULL,
  certificate_number VARCHAR(100) UNIQUE NOT NULL,
  issued_at DATETIME NOT NULL,
  expiry_date DATETIME,
  pdf_url VARCHAR(1000),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_certificates_user (user_id),
  KEY idx_certificates_course (course_id),
  CONSTRAINT fk_certificates_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_certificates_course FOREIGN KEY (course_id)
    REFERENCES courses (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Enhanced course_enrollments table (add new columns)
ALTER TABLE course_enrollments ADD COLUMN IF NOT EXISTS enrollment_status 
  ENUM('active', 'suspended', 'completed', 'dropped') DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS certificate_earned BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS certificate_issued_at DATETIME,
  ADD COLUMN IF NOT EXISTS progress_percent SMALLINT DEFAULT 0;

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_enrollments_status ON course_enrollments(enrollment_status);
CREATE INDEX IF NOT EXISTS idx_enrollments_certificate ON course_enrollments(certificate_earned);
CREATE INDEX IF NOT EXISTS idx_materials_position ON course_materials(position);
CREATE INDEX IF NOT EXISTS idx_questions_position ON quiz_questions(position);

-- Add views for common queries

-- View: Course Statistics
CREATE OR REPLACE VIEW course_stats AS
SELECT 
  c.id,
  c.title,
  COUNT(DISTINCT ce.user_id) as total_students,
  COUNT(DISTINCT CASE WHEN ce.enrollment_status = 'active' THEN ce.user_id END) as active_students,
  COUNT(DISTINCT CASE WHEN ce.certificate_earned THEN ce.user_id END) as completed_students,
  AVG(ce.progress_percent) as avg_progress,
  COUNT(DISTINCT l.id) as total_lessons,
  COUNT(DISTINCT q.id) as total_quizzes,
  COUNT(DISTINCT a.id) as total_assignments
FROM courses c
LEFT JOIN course_enrollments ce ON c.id = ce.course_id
LEFT JOIN lessons l ON c.id = l.course_id
LEFT JOIN quizzes q ON c.id = q.course_id
LEFT JOIN assignments a ON c.id = a.course_id
GROUP BY c.id, c.title;

-- View: Student Course Progress
CREATE OR REPLACE VIEW student_course_progress AS
SELECT 
  ce.user_id,
  ce.course_id,
  c.title as course_title,
  COUNT(DISTINCT l.id) as total_lessons,
  COUNT(DISTINCT sp.lesson_id) as lessons_started,
  COUNT(DISTINCT CASE WHEN sp.status = 'completed' THEN sp.lesson_id END) as lessons_completed,
  AVG(sp.time_spent_minutes) as avg_time_per_lesson,
  CEIL(COUNT(DISTINCT CASE WHEN sp.status = 'completed' THEN sp.lesson_id END) * 100.0 / 
    NULLIF(COUNT(DISTINCT l.id), 0)) as progress_percent,
  ce.certificate_earned,
  ce.enrolled_at,
  ce.completed_at
FROM course_enrollments ce
JOIN courses c ON ce.course_id = c.id
LEFT JOIN lessons l ON c.id = l.course_id
LEFT JOIN student_progress sp ON ce.user_id = sp.user_id AND ce.course_id = sp.course_id
GROUP BY ce.user_id, ce.course_id, c.title, ce.certificate_earned, ce.enrolled_at, ce.completed_at;

-- View: Enrollment Pending Verification
CREATE OR REPLACE VIEW pending_enrollments AS
SELECT 
  ce.user_id,
  ce.course_id,
  u.name as student_name,
  u.email as student_email,
  c.title as course_title,
  ce.payment_status,
  ce.payment_amount,
  ce.enrolled_at,
  CASE 
    WHEN ce.payment_status = 'completed' AND ce.certificate_earned = FALSE THEN 'Ready to Grant Access'
    WHEN ce.payment_status = 'pending' THEN 'Awaiting Payment Verification'
    WHEN ce.payment_status = 'failed' THEN 'Payment Failed'
    ELSE 'Free Course'
  END as action_needed
FROM course_enrollments ce
JOIN users u ON ce.user_id = u.id
JOIN courses c ON ce.course_id = c.id
WHERE ce.enrollment_status = 'active'
ORDER BY ce.enrolled_at DESC;

-- View: Overdue Assignments
CREATE OR REPLACE VIEW overdue_assignments AS
SELECT 
  a.id as assignment_id,
  a.title as assignment_title,
  c.title as course_title,
  ss.user_id,
  u.name as student_name,
  u.email as student_email,
  a.due_date,
  DATEDIFF(NOW(), a.due_date) as days_overdue,
  ss.submitted_at,
  ss.score,
  CASE 
    WHEN ss.id IS NULL THEN 'Not Submitted'
    WHEN ss.score IS NULL THEN 'Submitted - Pending Grade'
    ELSE 'Graded'
  END as status
FROM assignments a
JOIN courses c ON a.course_id = c.id
JOIN course_enrollments ce ON c.id = ce.course_id
JOIN users u ON ce.user_id = u.id
LEFT JOIN student_submissions ss ON a.id = ss.assignment_id AND u.id = ss.user_id
WHERE a.due_date < NOW() AND ce.enrollment_status = 'active'
ORDER BY a.due_date ASC;
