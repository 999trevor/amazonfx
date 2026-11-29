# 🎓 Amazon FX Academy - Course Enrollment System

## Overview
The enrollment system allows users to register and enroll in courses in one seamless flow.

## Database Schema

### Tables
1. **courses** - Stores course information
   - id, title, description, level (beginner/intermediate/advanced/professional)
   - estimated_minutes, status (draft/published/archived)

2. **course_enrollments** - Tracks user course enrollments
   - user_id, course_id (composite primary key)
   - enrolled_at, completed_at (nullable)

## Backend API Endpoints

### GET /courses
- Returns all published courses
- No authentication required

### GET /courses/enrolled
- Returns courses the authenticated user is enrolled in
- Requires authentication

### POST /courses/:courseId/enroll
- Enrolls authenticated user in a course
- Requires authentication
- Returns error if already enrolled or course not found

### POST /courses/:courseId/complete
- Marks a course as completed for authenticated user
- Requires authentication
- Sets completed_at timestamp

## Frontend Flow

### 1. User Registration + Enrollment
When a user clicks "ENROLL NOW" on a course:
1. Modal opens with registration form
2. User fills: Full Name, Email, Password, Confirm Password, Phone (optional)
3. User accepts Terms and Privacy
4. Form submits to `/auth/register` endpoint
5. On success, receives JWT token
6. Automatically enrolls in selected course via `/courses/:id/enroll`
7. Token stored in localStorage

### 2. Course Cards
- 4 levels: Beginner, Intermediate, Advanced, Professional
- Each card shows:
  - Level badge with icon
  - Title and subtitle
  - Description
  - Key topics (first 3 + count)
  - Stats (lessons, hours, resources)
  - "ENROLL NOW" button

### 3. Animations
- Cards fade in with stagger delay
- Hover effects on cards and buttons
- Modal scales in smoothly
- Input fields glow on focus

## Database Records

Current courses in database:

| ID | Title | Level | Minutes | Status |
|----|-------|-------|---------|--------|
| 1 | Forex Trading Fundamentals | beginner | 180 | published |
| 2 | Technical Analysis & Market Structure | intermediate | 360 | published |
| 3 | Professional Trading & Automation | advanced | 600 | published |
| 4 | Institutional Trading & Fund Management | professional | 900 | published |

## Testing Enrollment

### Manual Test:
1. Navigate to http://localhost:5173/dashboard (Courses page)
2. Click "ENROLL NOW" on any course
3. Fill in the registration form
4. Submit form
5. Check database: `SELECT * FROM course_enrollments;`

### Check Enrollments:
```bash
cd backend
node check-courses.js
```

## Files Modified

### Backend:
- `src/routes/courses.js` - Added enrollment endpoints
- `database/schema.sql` - Added 'professional' level
- `database/migrations/003_add_course_enrollment.sql` - Migration script

### Frontend:
- `app/components/courses/course-catalog.tsx` - Full enrollment UI with animations

## Security
- Enrollment requires authentication (JWT token)
- Passwords are hashed before storage
- Users cannot enroll in same course twice
- Only published courses can be enrolled

## Next Steps
- [ ] Add payment integration for paid courses
- [ ] Add progress tracking per lesson
- [ ] Add course completion certificates
- [ ] Add email notifications on enrollment
- [ ] Add course reviews and ratings
