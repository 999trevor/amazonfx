# 🧪 Course Management End-to-End Testing Guide

## Overview
This guide documents testing procedures to verify the complete course management and enrollment system works end-to-end from frontend to database.

## Prerequisites
- Backend running on http://localhost:4000
- Frontend running on http://localhost:5173
- Database migration completed (007_course_management.sql)
- Admin user logged in with credentials: trovenopige@gmail.com / 999_KELLY

---

## Phase 1: Backend API Testing

### 1.1 Test Admin Authentication
**Objective:** Verify admin user can authenticate and get session cookie

```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{
    "email": "trovenopige@gmail.com",
    "password": "999_KELLY"
  }'
```

**Expected Response:**
```json
{
  "user": {
    "id": 1,
    "name": "Admin User",
    "email": "trovenopige@gmail.com",
    "role": "admin"
  }
}
```

---

### 1.2 Test Course Creation
**Objective:** Create a new course via API

```bash
curl -X POST http://localhost:4000/api/admin-courses \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "title": "Advanced JavaScript",
    "description": "Learn advanced JavaScript concepts",
    "level": "advanced",
    "estimated_minutes": 480,
    "is_free": false,
    "price": 99.99,
    "category": "Programming",
    "thumbnail_url": "https://example.com/js.jpg",
    "requirements": "Basic JavaScript knowledge",
    "learning_outcomes": "Master async/await and closures"
  }'
```

**Expected Response:**
- Status: 201 Created
- Returns: `{ "course": { "id": <ID>, "title": "Advanced JavaScript", ... } }`
- Note: **Save the course ID for next tests** (e.g., `COURSE_ID=1`)

---

### 1.3 Test Course Retrieval
**Objective:** Fetch created course details

```bash
curl -X GET http://localhost:4000/api/admin-courses/1 \
  -H "Content-Type: application/json" \
  -b cookies.txt
```

**Expected Response:**
- Status: 200 OK
- Contains course with all fields including `lessons: []` (empty array)

---

### 1.4 Test Lesson Creation
**Objective:** Add lesson to course

```bash
curl -X POST http://localhost:4000/api/admin-courses/1/lessons \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "title": "Async/Await Deep Dive",
    "content": "Understanding promises and async/await patterns",
    "estimated_minutes": 45
  }'
```

**Expected Response:**
- Status: 201 Created
- Returns: `{ "lesson": { "id": <ID>, "title": "Async/Await Deep Dive", ... } }`
- Note: **Save the lesson ID** (e.g., `LESSON_ID=1`)

---

### 1.5 Test Material Upload
**Objective:** Add material to lesson

```bash
curl -X POST http://localhost:4000/api/admin-courses/1/lessons/1/materials \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "title": "Async/Await Video",
    "material_type": "video",
    "url": "https://example.com/async-await.mp4"
  }'
```

**Expected Response:**
- Status: 201 Created
- Returns material object with ID

---

### 1.6 Test Quiz Creation
**Objective:** Create quiz for course

```bash
curl -X POST http://localhost:4000/api/admin-courses/1/quizzes \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "title": "Async/Await Quiz",
    "description": "Test your knowledge of async/await",
    "passing_score": 70,
    "max_attempts": 3,
    "time_limit_minutes": 30
  }'
```

**Expected Response:**
- Status: 201 Created
- Returns: `{ "quiz": { "id": <ID>, ... } }`
- Note: **Save the quiz ID** (e.g., `QUIZ_ID=1`)

---

### 1.7 Test Assignment Creation
**Objective:** Create assignment for course

```bash
curl -X POST http://localhost:4000/api/admin-courses/1/assignments \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "title": "Build Async Project",
    "description": "Create a real-world async application",
    "instructions": "Build a weather app using async/await",
    "due_date": "2024-12-31T23:59:59Z",
    "points": 100
  }'
```

**Expected Response:**
- Status: 201 Created
- Returns assignment with ID

---

### 1.8 Test Course Publish
**Objective:** Publish course (requires at least 1 lesson)

```bash
curl -X PATCH http://localhost:4000/api/admin-courses/1/publish \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{}'
```

**Expected Response:**
- Status: 200 OK
- Course status changes from "draft" to "published"

---

### 1.9 Test Course Statistics
**Objective:** Get course analytics

```bash
curl -X GET http://localhost:4000/api/admin-courses/1/stats \
  -H "Content-Type: application/json" \
  -b cookies.txt
```

**Expected Response:**
- Status: 200 OK
- Returns stats like: students_enrolled, lessons_count, avg_completion_rate

---

### 1.10 Test Course Archive
**Objective:** Archive course

```bash
curl -X PATCH http://localhost:4000/api/admin-courses/1/archive \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{}'
```

**Expected Response:**
- Status: 200 OK
- Course status changes to "archived"

---

## Phase 2: Enrollment Management API Testing

### 2.1 Test View Pending Enrollments
**Objective:** Get pending enrollment requests

```bash
curl -X GET http://localhost:4000/api/admin-enrollments/pending \
  -H "Content-Type: application/json" \
  -b cookies.txt
```

**Expected Response:**
- Status: 200 OK
- Returns array of pending enrollments (if any exist)

---

### 2.2 Test Approve Enrollment
**Objective:** Approve student enrollment

```bash
curl -X PATCH http://localhost:4000/api/admin-enrollments/2/course/1/approve \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{}'
```

**Expected Response:**
- Status: 200 OK
- Enrollment status changes to "active"

---

### 2.3 Test Payment Verification
**Objective:** Verify paid enrollment

```bash
curl -X PATCH http://localhost:4000/api/admin-enrollments/2/course/1/verify-payment \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "transaction_id": "TXN123456789",
    "amount_paid": 99.99,
    "payment_method": "credit_card"
  }'
```

**Expected Response:**
- Status: 200 OK
- Payment status changes to "completed"

---

### 2.4 Test Certificate Issuance
**Objective:** Issue certificate to student

```bash
curl -X POST http://localhost:4000/api/admin-enrollments/2/course/1/certificate \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "issue_date": "2024-11-15",
    "expiry_date": "2025-11-15"
  }'
```

**Expected Response:**
- Status: 201 Created
- Certificate created and linked to enrollment

---

### 2.5 Test Enrollment Suspension
**Objective:** Suspend student enrollment

```bash
curl -X PATCH http://localhost:4000/api/admin-enrollments/2/course/1/suspend \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{}'
```

**Expected Response:**
- Status: 200 OK
- Enrollment status changes to "suspended"

---

## Phase 3: Frontend UI Testing

### 3.1 Admin Login
1. Navigate to http://localhost:5173/admin-login
2. Login with: trovenopige@gmail.com / 999_KELLY
3. Should redirect to /admin dashboard

**Verify:** ✅ Successfully logged in

---

### 3.2 Course Management Tab
1. Click "Courses" in sidebar
2. Should load CoursesManagement component

**Expected:**
- Course list loads (if any exist)
- "Create Course" button visible
- Search functionality works

**Verify:** ✅ Component renders correctly

---

### 3.3 Create Course (UI)
1. Click "+ Create Course" button
2. Fill form:
   - Title: "React Fundamentals"
   - Description: "Learn React basics"
   - Level: "beginner"
   - Duration: 240 minutes
   - Is Free: Toggle to OFF
   - Price: 49.99
3. Click "Save Course"

**Expected:** ✅ Course created, appears in list

---

### 3.4 View Course Details
1. Click "Details" button on course
2. Should open modal showing:
   - Course info
   - Lessons list (empty for new course)
   - Quizzes count
   - Assignments count

**Verify:** ✅ Modal displays correctly

---

### 3.5 Lesson Management Tab
1. Courses tab: Create a course (if not exists)
2. Click "Lessons" in sidebar
3. If course selected, should show lesson management UI

**Expected:** ✅ Lesson management loads

---

### 3.6 Add Lesson (UI)
1. In Lesson Management, click "+ Add Lesson"
2. Fill form:
   - Title: "Getting Started"
   - Content: "Introduction to React"
   - Duration: 30 minutes
3. Click "Save Lesson"

**Expected:** ✅ Lesson created, appears in list

---

### 3.7 Add Material (UI)
1. In lesson list, click "Materials" button
2. Click "+ Add Material"
3. Fill form:
   - Title: "Getting Started Video"
   - Type: "Video"
   - URL: "https://example.com/video.mp4"
4. Click "Add Material"

**Expected:** ✅ Material added to lesson

---

### 3.8 Quiz/Assignment Tab
1. Click "Quizzes & Assignments" in sidebar
2. Should show two tabs: Quizzes and Assignments

**Verify:** ✅ Component renders with both tabs

---

### 3.9 Create Quiz (UI)
1. In Quizzes tab, click "+ Create Quiz"
2. Fill form:
   - Title: "React Basics Quiz"
   - Description: "Test your knowledge"
   - Passing Score: 70%
   - Max Attempts: 3
3. Click "Save Quiz"

**Expected:** ✅ Quiz created

---

### 3.10 Add Quiz Question (UI)
1. In quiz list, click "Questions" button
2. Click "+ Add Question"
3. Fill form:
   - Question: "What is React?"
   - Type: "Multiple Choice"
   - Points: 5
   - Options:
     - "A JavaScript library" (check as correct)
     - "A CSS framework"
     - "A backend framework"
4. Click "Add Question"

**Expected:** ✅ Question added to quiz

---

### 3.11 Create Assignment (UI)
1. Switch to Assignments tab
2. Click "+ Create Assignment"
3. Fill form:
   - Title: "React Project"
   - Description: "Build a simple React app"
   - Instructions: "Create a to-do list app"
   - Due Date: 2024-12-31
   - Points: 100
4. Click "Save Assignment"

**Expected:** ✅ Assignment created

---

### 3.12 Enrollment Management Tab
1. Click "Enrollments" in sidebar
2. Should show enrollment management UI

**Expected:** ✅ Component renders

---

### 3.13 View Pending Enrollments (UI)
1. In Enrollment Management, check "Pending Approval" tab
2. Should list pending enrollments (if any exist)

**Verify:** ✅ Lists load correctly

---

### 3.14 Approve Enrollment (UI)
1. If pending enrollments exist, click "Approve"
2. Should show success message

**Expected:** ✅ Enrollment approved

---

### 3.15 Progress Tracking Tab
1. Click "Progress Tracking" in sidebar
2. Should show analytics dashboard

**Expected:**
- 6 KPI cards visible (total, active, completed, progress, quiz, assignment)
- Student list with progress bars
- Filters work

**Verify:** ✅ Dashboard renders correctly

---

## Phase 4: Database Verification

### 4.1 Verify Tables Exist
```bash
mysql -h 127.0.0.1 -u root amazonfx -e "SHOW TABLES LIKE 'course%';" 
```

**Expected:** Lists: courses, course_enrollments, course_materials, course_stats

---

### 4.2 Verify Course Record
```bash
mysql -h 127.0.0.1 -u root amazonfx -e "SELECT * FROM courses WHERE title='React Fundamentals';"
```

**Expected:** Shows course record with correct data

---

### 4.3 Verify Lesson Record
```bash
mysql -h 127.0.0.1 -u root amazonfx -e "SELECT * FROM lessons WHERE course_id=1;"
```

**Expected:** Shows lesson records

---

### 4.4 Verify Material Record
```bash
mysql -h 127.0.0.1 -u root amazonfx -e "SELECT * FROM course_materials WHERE lesson_id=1;"
```

**Expected:** Shows material records

---

### 4.5 Verify Quiz Record
```bash
mysql -h 127.0.0.1 -u root amazonfx -e "SELECT * FROM quizzes WHERE course_id=1;"
```

**Expected:** Shows quiz records

---

### 4.6 Verify Assignment Record
```bash
mysql -h 127.0.0.1 -u root amazonfx -e "SELECT * FROM assignments WHERE course_id=1;"
```

**Expected:** Shows assignment records

---

## Summary Checklist

### Backend APIs
- [ ] Admin login successful
- [ ] Course creation works (returns ID)
- [ ] Course retrieval shows all fields
- [ ] Lesson creation works
- [ ] Material upload works
- [ ] Quiz creation works
- [ ] Assignment creation works
- [ ] Course publish succeeds
- [ ] Course stats retrieve correctly
- [ ] Enrollment approval works
- [ ] Payment verification works
- [ ] Certificate issuance works

### Frontend UI
- [ ] Admin dashboard loads
- [ ] Course Management tab renders
- [ ] Create course form works
- [ ] Course details modal shows
- [ ] Lesson Management loads
- [ ] Create lesson works
- [ ] Add material works
- [ ] Quiz Builder loads
- [ ] Create quiz works
- [ ] Add question works
- [ ] Create assignment works
- [ ] Enrollment Management loads
- [ ] Progress Tracking loads

### Database
- [ ] All 17 tables created
- [ ] Courses table has records
- [ ] Lessons table has records
- [ ] Materials table has records
- [ ] Quizzes table has records
- [ ] Assignments table has records
- [ ] Views exist and work

---

## Troubleshooting

### If Course Creation Fails
1. Check admin is logged in (401 error means not authenticated)
2. Verify course title is unique
3. Check all required fields are present
4. Look for validation errors in response

### If Lesson Creation Fails
1. Ensure course exists (404 means course not found)
2. Check lesson title is not empty
3. Verify course_id is correct

### If Material Upload Fails
1. Check lesson exists (404 means lesson not found)
2. Material URL must be valid format
3. Material type must be one of: video, pdf, document, link

### If Quiz Creation Fails
1. Check course exists
2. Passing score must be 0-100
3. Max attempts must be positive or -1 (unlimited)

### If Frontend Tests Fail
1. Ensure backend is running: `curl http://localhost:4000/api/health`
2. Check console for JavaScript errors
3. Verify API_URL in frontend/app/lib/api.ts points to localhost:4000
4. Clear browser cache and reload

---

## Next Steps

After successful end-to-end testing:
1. ✅ All endpoints verified working
2. ✅ All UI components rendering correctly
3. ✅ Database integrity confirmed
4. ✅ Ready for user acceptance testing

---

**Testing completed by:** [Your Name]  
**Date:** [Date]  
**Status:** ✅ PASSED / ❌ FAILED
