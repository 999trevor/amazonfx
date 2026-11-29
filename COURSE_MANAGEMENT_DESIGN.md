# 📚 Course Management & Enrollment System - Design Document

## Data Model Overview

### Core Entities

#### 1. **Courses** (Already Exists)
```
- id (BIGINT)
- title (VARCHAR)
- description (TEXT)
- level (ENUM: beginner, intermediate, advanced, professional)
- estimated_minutes (SMALLINT)
- status (ENUM: draft, published, archived)
- price (DECIMAL)
- is_free (BOOLEAN)
- instructor_id (BIGINT FK → users)
- category (VARCHAR)
- thumbnail_url (VARCHAR) - Course cover image
- requirements (TEXT) - Prerequisites
- learning_outcomes (TEXT) - What students will learn
- created_at, updated_at
```

#### 2. **Lessons** (Already Exists - Enhance)
```
- id (BIGINT)
- course_id (BIGINT FK → courses)
- title (VARCHAR)
- content (MEDIUMTEXT)
- position (SMALLINT) - Order in course
- estimated_minutes (SMALLINT)
- created_at
```

#### 3. **Course Materials** (NEW)
```
- id (BIGINT)
- lesson_id (BIGINT FK → lessons)
- type (ENUM: video, pdf, image, document, link)
- title (VARCHAR)
- url (VARCHAR) - Uploaded file path
- size_mb (DECIMAL) - File size
- position (SMALLINT) - Order in lesson
- created_at
```

#### 4. **Quizzes** (NEW)
```
- id (BIGINT)
- course_id (BIGINT FK → courses)
- lesson_id (BIGINT FK → lessons) - Optional, can be course-level
- title (VARCHAR)
- description (TEXT)
- passing_score (SMALLINT) - % required to pass
- attempts_allowed (SMALLINT) - Max attempts (-1 = unlimited)
- time_limit_minutes (SMALLINT) - Optional
- created_at, updated_at
```

#### 5. **Quiz Questions** (NEW)
```
- id (BIGINT)
- quiz_id (BIGINT FK → quizzes)
- question_text (TEXT)
- question_type (ENUM: multiple_choice, true_false, short_answer, essay)
- position (SMALLINT) - Order
- points (SMALLINT) - Score for this question
- created_at
```

#### 6. **Quiz Options** (NEW) - For multiple choice
```
- id (BIGINT)
- question_id (BIGINT FK → quiz_questions)
- option_text (TEXT)
- is_correct (BOOLEAN)
- position (SMALLINT)
- created_at
```

#### 7. **Assignments** (NEW)
```
- id (BIGINT)
- course_id (BIGINT FK → courses)
- lesson_id (BIGINT FK → lessons) - Optional
- title (VARCHAR)
- description (TEXT)
- due_date (DATETIME)
- max_score (SMALLINT)
- created_at, updated_at
```

#### 8. **Student Submissions** (NEW)
```
- id (BIGINT)
- assignment_id (BIGINT FK → assignments)
- user_id (BIGINT FK → users)
- submission_text (MEDIUMTEXT)
- submission_file_url (VARCHAR)
- submitted_at (DATETIME)
- score (SMALLINT) - NULL if not graded
- feedback (TEXT)
- graded_at (DATETIME)
- graded_by (BIGINT FK → users) - Instructor
- created_at
```

#### 9. **Quiz Attempts** (NEW)
```
- id (BIGINT)
- quiz_id (BIGINT FK → quizzes)
- user_id (BIGINT FK → users)
- started_at (DATETIME)
- completed_at (DATETIME) - NULL if in progress
- score (SMALLINT)
- percentage (DECIMAL)
- status (ENUM: in_progress, completed, abandoned)
- created_at
```

#### 10. **Quiz Answers** (NEW)
```
- id (BIGINT)
- attempt_id (BIGINT FK → quiz_attempts)
- question_id (BIGINT FK → quiz_questions)
- answer_text (TEXT)
- selected_option_id (BIGINT FK → quiz_options) - For multiple choice
- is_correct (BOOLEAN)
- points_earned (SMALLINT)
- created_at
```

#### 11. **Course Enrollments** (Already Exists - Enhance)
```
- user_id (BIGINT FK → users)
- course_id (BIGINT FK → courses)
- enrolled_at (TIMESTAMP)
- completed_at (TIMESTAMP)
- progress_percent (SMALLINT) - 0-100
- last_accessed_at (TIMESTAMP)
- payment_status (ENUM: free, pending, completed, failed)
- payment_amount (DECIMAL)
- payment_method (VARCHAR)
- transaction_id (VARCHAR)
- certificate_earned (BOOLEAN)
- certificate_issued_at (TIMESTAMP)
- enrollment_status (ENUM: active, suspended, completed, dropped)
```

#### 12. **Student Progress** (NEW - Detailed tracking)
```
- id (BIGINT)
- user_id (BIGINT FK → users)
- course_id (BIGINT FK → courses)
- lesson_id (BIGINT FK → lessons)
- status (ENUM: not_started, in_progress, completed)
- completed_at (TIMESTAMP)
- time_spent_minutes (INT)
- last_accessed_at (TIMESTAMP)
- created_at, updated_at
```

#### 13. **Certificates** (NEW)
```
- id (BIGINT)
- user_id (BIGINT FK → users)
- course_id (BIGINT FK → courses)
- certificate_number (VARCHAR UNIQUE)
- issued_at (TIMESTAMP)
- expiry_date (TIMESTAMP) - Optional
- pdf_url (VARCHAR)
- created_at
```

---

## API Endpoints

### Course Management

**Create Course**
```
POST /api/admin/courses
{
  title, description, level, estimated_minutes, price, is_free,
  category, requirements, learning_outcomes, thumbnail_url
}
→ { id, ...course }
```

**Get All Courses**
```
GET /api/admin/courses?page=1&limit=20&status=published&search=query
→ { courses: [...], pagination: {...} }
```

**Get Course Details**
```
GET /api/admin/courses/:id
→ { course, lessons: [...], materials: [...], quizzes: [...] }
```

**Update Course**
```
PATCH /api/admin/courses/:id
{ title, description, level, status, price, is_free, ... }
→ { success, course }
```

**Publish Course**
```
PATCH /api/admin/courses/:id/publish
→ { success, status: "published" }
```

**Delete Course**
```
DELETE /api/admin/courses/:id
→ { success, deleted }
```

### Lesson Management

**Create Lesson**
```
POST /api/admin/courses/:courseId/lessons
{ title, content, position, estimated_minutes }
→ { id, lesson }
```

**Update Lesson**
```
PATCH /api/admin/courses/:courseId/lessons/:lessonId
{ title, content, position, estimated_minutes }
→ { success, lesson }
```

**Delete Lesson**
```
DELETE /api/admin/courses/:courseId/lessons/:lessonId
→ { success, deleted }
```

### Course Materials

**Upload Material**
```
POST /api/admin/lessons/:lessonId/materials
{ type, title, url, size_mb, position }
→ { id, material }
```

**Delete Material**
```
DELETE /api/admin/lessons/:lessonId/materials/:materialId
→ { success, deleted }
```

### Quiz Management

**Create Quiz**
```
POST /api/admin/courses/:courseId/quizzes
{ title, description, passing_score, attempts_allowed, time_limit_minutes }
→ { id, quiz }
```

**Add Quiz Question**
```
POST /api/admin/quizzes/:quizId/questions
{ question_text, question_type, position, points }
→ { id, question }
```

**Add Quiz Options** (For multiple choice)
```
POST /api/admin/questions/:questionId/options
{ option_text, is_correct, position }
→ { id, option }
```

### Assignment Management

**Create Assignment**
```
POST /api/admin/courses/:courseId/assignments
{ title, description, due_date, max_score }
→ { id, assignment }
```

**Grade Submission**
```
PATCH /api/admin/assignments/:assignmentId/submissions/:submissionId
{ score, feedback }
→ { success, submission }
```

### Enrollment Management

**Get Course Enrollments**
```
GET /api/admin/courses/:courseId/enrollments?status=active&search=query
→ { enrollments: [...], pagination }
```

**Approve Enrollment**
```
PATCH /api/admin/enrollments/:enrollmentId/approve
→ { success, enrollment }
```

**Reject Enrollment**
```
PATCH /api/admin/enrollments/:enrollmentId/reject
→ { success, enrollment }
```

**Verify Payment**
```
PATCH /api/admin/enrollments/:enrollmentId/verify-payment
→ { success, enrollment }
```

**Issue Certificate**
```
POST /api/admin/enrollments/:enrollmentId/certificate
→ { success, certificate_url }
```

**Get Student Progress**
```
GET /api/admin/courses/:courseId/student/:userId/progress
→ { progress: {...}, lessons: [...], quiz_scores: [...] }
```

---

## Frontend Screens

### 1. Course Management Tab
- List of all courses (create/edit/delete/publish)
- Search and filters
- Bulk actions
- Course preview

### 2. Course Editor
- Course details form
- Lesson management
- Material uploads
- Quiz builder
- Assignment creator

### 3. Enrollment Management Tab
- View pending enrollments
- Approve/reject enrollments
- Verify payments
- Issue certificates
- View student progress

### 4. Student Progress View
- Progress bar per lesson
- Quiz scores
- Assignment grades
- Time spent
- Completion status

---

## Database Relationships

```
Courses
  ├─ Lessons (1:M)
  │  ├─ Materials (1:M)
  │  ├─ Quizzes (1:M)
  │  │  ├─ Questions (1:M)
  │  │  │  ├─ Options (1:M)
  │  │  │  └─ Answers (via Quiz Attempts)
  │  │  └─ Attempts (1:M)
  │  │     └─ Answers (1:M)
  │  └─ Assignments (1:M)
  │     └─ Submissions (1:M)
  ├─ Enrollments (1:M via Junction)
  ├─ Progress (1:M)
  └─ Certificates (1:M)

Users
  ├─ Enrollments (1:M)
  ├─ Progress (1:M)
  ├─ Quiz Attempts (1:M)
  ├─ Submissions (1:M)
  └─ Certificates (1:M)
```

---

## Implementation Phases

### Phase 1: Database & Backend
1. Create migration SQL file with all tables
2. Add backend CRUD endpoints for courses
3. Add lesson management endpoints
4. Add quiz & assignment endpoints
5. Add enrollment verification endpoints

### Phase 2: Enrollment Features
1. Add approval/rejection logic
2. Add payment verification
3. Add certificate generation
4. Add progress tracking

### Phase 3: Frontend UI
1. Course management tab
2. Course editor form
3. Lesson builder
4. Enrollment management tab
5. Progress tracking view

### Phase 4: Testing
1. Test end-to-end course creation
2. Test enrollments
3. Test payment verification
4. Test certificate generation
5. Test progress tracking

---

## Key Features

✅ **Course Management:**
- Create, edit, publish, archive courses
- Multiple difficulty levels
- Paid and free courses
- Course categories
- Learning outcomes tracking

✅ **Content Management:**
- Add lessons with content
- Upload materials (video, PDF, documents)
- Organize materials by position
- Track lesson completion

✅ **Assessments:**
- Create quizzes with multiple question types
- Set passing scores and attempt limits
- Time-based quizzes
- Auto-grading for objective questions

✅ **Assignments:**
- Create assignments with due dates
- Collect student submissions
- Grade and provide feedback
- Track submission history

✅ **Enrollment Control:**
- Approve/reject enrollments
- Verify payments before access
- Issue completion certificates
- Manage enrollment status

✅ **Progress Tracking:**
- Per-student progress tracking
- Lesson completion status
- Quiz scores
- Assignment grades
- Time spent on course

---

## Database Size Considerations

- **courses**: ~100-1000 rows
- **lessons**: ~10-50 per course (1000-50000 rows)
- **materials**: ~30-100 per course (3000-100000 rows)
- **quizzes**: ~5-20 per course (500-20000 rows)
- **enrollments**: ~100-10000 rows
- **progress**: ~100-100000 rows (per student-lesson)
- **certificates**: ~10-1000 rows

---

## Security Considerations

- ✅ Admin-only course creation/editing
- ✅ Payment verification before access
- ✅ Certificate authenticity (unique numbers, issued dates)
- ✅ Audit trail for grade changes
- ✅ Prevent unauthorized progress updates
- ✅ Validate quiz/assignment submissions

---

## Success Criteria

✅ Can create and publish courses
✅ Can add lessons and materials
✅ Can create quizzes and assignments
✅ Can view and manage enrollments
✅ Can verify payments
✅ Can issue certificates
✅ Can track student progress
✅ All operations persist to database
✅ All end-to-end flows tested
