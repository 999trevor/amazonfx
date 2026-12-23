CREATE TABLE IF NOT EXISTS course_modules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  course_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NULL,
  position SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_course_modules_position (course_id, position),
  CONSTRAINT fk_course_modules_course FOREIGN KEY (course_id)
    REFERENCES courses (id) ON DELETE CASCADE
) ENGINE=InnoDB;

ALTER TABLE lessons
  ADD COLUMN IF NOT EXISTS module_id BIGINT UNSIGNED NULL AFTER course_id;

CREATE INDEX IF NOT EXISTS idx_lessons_module_position
  ON lessons (module_id, position);

ALTER TABLE lessons
  ADD CONSTRAINT fk_lessons_module FOREIGN KEY (module_id)
    REFERENCES course_modules (id) ON DELETE SET NULL;

INSERT INTO course_modules (course_id, title, position)
SELECT DISTINCT l.course_id, 'Course content', 0
FROM lessons l
LEFT JOIN course_modules cm
  ON cm.course_id = l.course_id AND cm.position = 0
WHERE cm.id IS NULL;

UPDATE lessons l
JOIN course_modules cm
  ON cm.course_id = l.course_id AND cm.position = 0
SET l.module_id = cm.id
WHERE l.module_id IS NULL;

CREATE TABLE IF NOT EXISTS student_saved_courses (
  user_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED NOT NULL,
  saved_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, course_id),
  KEY idx_saved_courses_user_saved (user_id, saved_at),
  CONSTRAINT fk_saved_courses_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_courses_course FOREIGN KEY (course_id)
    REFERENCES courses (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_saved_lessons (
  user_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED NOT NULL,
  saved_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, lesson_id),
  KEY idx_saved_lessons_user_saved (user_id, saved_at),
  CONSTRAINT fk_saved_lessons_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_lessons_lesson FOREIGN KEY (lesson_id)
    REFERENCES lessons (id) ON DELETE CASCADE
) ENGINE=InnoDB;
