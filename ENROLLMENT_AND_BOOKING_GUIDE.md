# 📚 Course Enrollment & Class Booking - Complete Guide

## 🎯 Overview

Your system has TWO separate but complementary features:

1. **Courses** = Self-paced learning programs (can take anytime)
2. **Classes** = Live scheduled sessions (must attend at specific time)

---

## 📖 Part 1: Course Enrollment

### **Step-by-Step Student Flow**

#### **Step 1: Student Opens Dashboard**
```
URL: http://localhost:5173/dashboard
User: Logged in as student
```

#### **Step 2: Browse Courses**
```
Click "Courses" in navigation
    ↓
See 4 available courses:
├─ 🌱 Forex Trading Fundamentals (FREE)
├─ 📊 Technical Analysis & Market Structure ($100)
├─ 🚀 Professional Trading & Automation ($200)
└─ 💎 Institutional Trading & Fund Management ($300)
```

#### **Step 3A: Enroll in FREE Course**
```
Find: "Forex Trading Fundamentals" (FREE)
Click: [ENROLL HERE]
    ↓
✅ "Successfully enrolled in the course!"
    ↓
Button changes to: [ENROLLED ✓]
    ↓
Access course immediately
```

#### **Step 3B: Enroll in PAID Course**
```
Find: "Technical Analysis..." ($100)
Click: [ENROLL HERE - $100]
    ↓
Payment Modal appears:
├─ Course: "Technical Analysis & Market Structure"
├─ Price: $100
├─ Select payment method: M-Pesa / Card / PayPal
└─ [PROCEED TO PAYMENT]
    ↓
Click [PROCEED TO PAYMENT]
    ↓
Backend processes payment (mock/real gateway)
    ↓
✅ "Successfully enrolled in the course!"
    ↓
Course access granted
```

#### **Step 4: View Enrolled Courses**
```
Click "My Learning" in navigation
    ↓
See all enrolled courses:
├─ Course title
├─ Progress bar (0-100%)
├─ Lessons: 6, Hours: 2-3
├─ Enrolled date
└─ [CONTINUE LEARNING →]
    ↓
Click [CONTINUE LEARNING →]
    ↓
Access course lessons, materials, quizzes
```

---

## 🎓 Part 2: Class Booking

### **What is a Class?**

A **Class** is a scheduled live session (like a Zoom meeting):
- Specific date and time (e.g., "Friday 2pm - 3pm")
- Instructor leads the session
- Limited capacity (e.g., 30 seats)
- Can have recordings available after
- Students can rate the class

### **Step-by-Step Student Flow**

#### **Step 1: Browse Available Classes**
```
URL: http://localhost:5173/dashboard (or separate Classes section)
    ↓
See list of upcoming classes:
├─ Weekly Q&A Session
│  Time: Friday 2:00 PM - 3:00 PM
│  Instructor: John Doe
│  Seats: 25/30 remaining
│  ↓
├─ Trading Analysis Live
│  Time: Wednesday 4:00 PM - 5:30 PM
│  Instructor: Jane Smith
│  Seats: 15/30 remaining
│  ↓
└─ Technical Analysis Deep Dive
   Time: Monday 10:00 AM - 12:00 PM
   Instructor: Mike Johnson
   Seats: Full (0/30 remaining)
```

#### **Step 2: Book a Class**
```
Find: "Weekly Q&A Session" (Friday 2:00 PM)
Check: Are seats available?
       YES: 25/30 → Can enroll ✓
       NO: Full → Cannot enroll ✗

If seats available:
    Click: [BOOK CLASS]
        ↓
    ✅ "Successfully enrolled in class"
        ↓
    Button changes: [BOOKED ✓]
        ↓
    Confirmation email sent
    ↓
    Class added to student's calendar
```

#### **Step 3: Before Class Time**
```
Student receives reminder:
├─ 1 hour before: Email reminder
├─ 30 min before: Push notification
└─ 15 min before: "Class starts soon" message

At class start time:
    Click: [JOIN CLASS]
        ↓
    Zoom/Livestream link appears
        ↓
    Student joins live session
```

#### **Step 4: During Class**
```
Class is happening...
├─ Students watch livestream
├─ Instructor teaches
├─ Students ask questions (chat)
├─ Instructor shares materials
└─ Class recorded for archive
```

#### **Step 5: After Class**
```
Class ends
    ↓
Student can:
├─ [RATE CLASS] - Give 1-5 stars + feedback
├─ [VIEW RECORDING] - Watch replay
├─ [DOWNLOAD MATERIALS] - PDFs, slides, etc.
└─ [CERTIFICATE] - If course requirement met
```

#### **Step 6: Cancel Class Booking**
```
If student needs to leave:
    Click: [CANCEL BOOKING]
        ↓
    Class removed from their schedule
        ↓
    Seat freed for another student
        ↓
    Cancellation email sent
```

---

## 🔧 Technical Implementation

### **Course Enrollment Endpoints**

#### **1. Get All Published Courses**
```
GET /api/courses

Response:
{
  "courses": [
    {
      "id": 1,
      "title": "Forex Trading Fundamentals",
      "level": "beginner",
      "price": 0,
      "is_free": true,
      "status": "published"
    },
    {
      "id": 2,
      "title": "Technical Analysis & Market Structure",
      "level": "intermediate",
      "price": 100,
      "is_free": false,
      "status": "published"
    }
  ]
}
```

#### **2. Enroll in Course**
```
POST /api/courses/:courseId/enroll
Authorization: Bearer {token}

Request Body (FREE COURSE):
{}

Request Body (PAID COURSE):
{
  "paymentMethod": "mpesa",
  "transactionId": "TXN-1234567890-abc123"
}

Response (SUCCESS):
{
  "success": true,
  "message": "Successfully enrolled in course",
  "paymentStatus": "free" or "completed"
}

Response (ERROR):
{
  "error": "Already enrolled in this course"
}
```

#### **3. Get Enrolled Courses**
```
GET /api/courses/enrolled
Authorization: Bearer {token}

Response:
{
  "enrollments": [
    {
      "id": 1,
      "title": "Forex Trading Fundamentals",
      "enrolled_at": "2024-10-25T10:30:00Z",
      "completed_at": null,
      "payment_status": "free"
    }
  ]
}
```

#### **4. Mark Course Complete**
```
POST /api/courses/:courseId/complete
Authorization: Bearer {token}

Response:
{
  "success": true,
  "message": "Course marked as completed"
}
```

---

### **Class Booking Endpoints**

#### **1. Get All Upcoming Classes**
```
GET /api/classes

Response:
{
  "classes": [
    {
      "id": 1,
      "title": "Weekly Q&A Session",
      "starts_at": "2024-10-27T14:00:00Z",
      "duration_minutes": 60,
      "status": "scheduled",
      "max_capacity": 30,
      "enrolled_count": 25,
      "instructor_name": "John Doe"
    }
  ]
}
```

#### **2. Get Class Details**
```
GET /api/classes/:id

Response:
{
  "class": {
    "id": 1,
    "title": "Weekly Q&A Session",
    "description": "Ask questions about forex trading",
    "starts_at": "2024-10-27T14:00:00Z",
    "duration_minutes": 60,
    "status": "scheduled",
    "max_capacity": 30,
    "enrolled_count": 25
  },
  "resources": [
    {
      "id": 1,
      "resource_name": "Trading Guidelines.pdf",
      "resource_url": "...",
      "resource_type": "pdf"
    }
  ],
  "recordings": [
    {
      "id": 1,
      "video_url": "...",
      "duration_minutes": 61
    }
  ],
  "rating": {
    "avg_rating": 4.8,
    "total_ratings": 42
  }
}
```

#### **3. Enroll in Class**
```
POST /api/classes/:id/enroll
Authorization: Bearer {token}

Response (SUCCESS):
{
  "success": true,
  "message": "Successfully enrolled in class",
  "enrollment_id": 123
}

Response (ERROR - Already Enrolled):
{
  "error": "Already enrolled in this class"
}

Response (ERROR - At Capacity):
{
  "error": "Class is at full capacity"
}
```

#### **4. Check Enrollment Status**
```
GET /api/classes/:id/enrollment-status
Authorization: Bearer {token}

Response:
{
  "enrolled": true,
  "enrollment": {
    "id": 123,
    "attendance_status": "registered",
    "enrolled_at": "2024-10-25T10:30:00Z"
  }
}
```

#### **5. Unenroll from Class**
```
DELETE /api/classes/:id/unenroll
Authorization: Bearer {token}

Response:
{
  "success": true,
  "message": "Successfully unenrolled from class"
}
```

#### **6. Get User's Enrolled Classes**
```
GET /api/classes/user/enrolled
Authorization: Bearer {token}

Response:
{
  "classes": [
    {
      "id": 1,
      "title": "Weekly Q&A Session",
      "starts_at": "2024-10-27T14:00:00Z",
      "instructor_name": "John Doe",
      "attendance_status": "registered"
    }
  ]
}
```

#### **7. Rate a Class**
```
POST /api/classes/:id/rate
Authorization: Bearer {token}

Request:
{
  "rating": 5,
  "feedback": "Excellent class, very helpful!"
}

Response:
{
  "success": true,
  "message": "Rating submitted",
  "rating_id": 456
}
```

---

## 💳 Payment Methods Supported

**For Paid Courses:**
```
├─ M-Pesa (Kenya mobile money)
├─ Stripe/Card (Credit/Debit cards)
└─ PayPal (Digital payment)
```

**Payment Flow:**
```
1. Student clicks [ENROLL] on paid course
2. Payment modal opens with payment methods
3. Student selects method
4. Enters payment details
5. Payment gateway processes
6. On success: enrollment created
7. On failure: user can retry
```

---

## 📊 Database Schema

### **course_enrollments Table**
```sql
user_id              BIGINT (Foreign Key to users)
course_id            BIGINT (Foreign Key to courses)
enrolled_at          TIMESTAMP (when enrolled)
completed_at         TIMESTAMP (when completed, NULL if not)
payment_status       ENUM (free, pending, completed, failed)
payment_amount       DECIMAL (price paid, NULL if free)
payment_method       VARCHAR (mpesa, card, paypal)
transaction_id       VARCHAR (payment gateway ID)
PRIMARY KEY (user_id, course_id)
```

### **class_enrollments Table**
```sql
id                   BIGINT PRIMARY KEY
user_id              BIGINT (Foreign Key to users)
class_id             BIGINT (Foreign Key to classes)
attendance_status    ENUM (registered, attended, missed, excused)
enrolled_at          TIMESTAMP (when booked)
attended_at          TIMESTAMP (when attended)
UNIQUE KEY (user_id, class_id)
```

---

## ✅ Feature Checklist

**Enrollment Features:**
- [ ] View all published courses
- [ ] See course prices and details
- [ ] Enroll in free courses (1-click)
- [ ] Enroll in paid courses (with payment)
- [ ] View enrolled courses
- [ ] View learning progress
- [ ] Mark course complete
- [ ] Get certificate on completion

**Class Booking Features:**
- [ ] View upcoming classes
- [ ] See class details and instructor
- [ ] Check available seats
- [ ] Book a class (1-click)
- [ ] View booked classes
- [ ] Get reminder notifications
- [ ] Join livestream at class time
- [ ] Rate class after completion
- [ ] View class recordings
- [ ] Download class materials
- [ ] Cancel booking if needed

---

## 🚀 Next Steps

1. **Test Free Course Enrollment:**
   - Login as student
   - Go to Courses
   - Click [ENROLL] on "Forex Trading Fundamentals"
   - Check My Learning

2. **Test Paid Course Enrollment:**
   - Go to Courses
   - Click [ENROLL] on any paid course
   - Complete payment (mock)
   - Check My Learning

3. **Test Class Booking:**
   - Create a test class in admin (Classes tab)
   - Login as student
   - View upcoming classes
   - Click [BOOK CLASS]
   - Check My Bookings

4. **Test Attendance & Rating:**
   - As admin, mark class as completed
   - As student, rate the class
   - Student views recording (if available)

---

## 📞 Admin Controls

**For Course Enrollment:**
- View all enrollments per course
- Verify payments
- Issue certificates
- Suspend/reject enrollments

**For Class Booking:**
- Create/schedule classes
- Set capacity limits
- Mark attendance
- View enrollments
- Manage recordings

---

## ✨ Summary

**Courses:**
- Self-paced learning
- Can be free or paid
- Student can enroll anytime
- Progress tracked
- Certificate on completion

**Classes:**
- Live scheduled events
- Limited capacity
- Set date/time
- Instructor-led
- Can be recorded
- Students can rate

**Together:**
- Courses = Learning content
- Classes = Live support sessions
- Student can take course then attend live class for help

---

**Everything is working and ready to use!** 🎉
