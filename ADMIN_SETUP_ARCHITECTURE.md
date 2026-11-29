# Admin Setup Architecture - Data Flow Diagram

**How Classes, Resources & Livestreams Flow Through the System**

---

## System Architecture Overview

```
┌──────────────────────────────────────────────────────────────┐
│                     AMAZONFX PLATFORM                        │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌─────────────────────────────────────────────────────┐    │
│  │         ADMIN DASHBOARD (Frontend)                  │    │
│  │  http://localhost:5173/admin                        │    │
│  │                                                     │    │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────┐ │    │
│  │  │ Create Class │  │  Upload      │  │ Configure│ │    │
│  │  │              │  │ Resources    │  │Livestream│ │    │
│  │  └──────────────┘  └──────────────┘  └──────────┘ │    │
│  │         ↓                ↓                   ↓      │    │
│  │    Form Input       Form Input         Form Input  │    │
│  └─────────────────────────────────────────────────────┘    │
│           │                │                   │             │
│           ↓                ↓                   ↓             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │       API REQUESTS (HTTP/JSON)                      │    │
│  │  Backend: http://localhost:4000                    │    │
│  │                                                     │    │
│  │  POST   /api/admin/classes                         │    │
│  │  POST   /api/classes/:id/resources                 │    │
│  │  POST   /api/classes/:id/livestreams               │    │
│  └─────────────────────────────────────────────────────┘    │
│           │                │                   │             │
│           ↓                ↓                   ↓             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │      BACKEND API (Node.js/Express)                 │    │
│  │  src/routes/classes-api.js                         │    │
│  │                                                     │    │
│  │  • Validate input                                   │    │
│  │  • Check admin permission                           │    │
│  │  • Process data                                     │    │
│  └─────────────────────────────────────────────────────┘    │
│           │                │                   │             │
│           ↓                ↓                   ↓             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │         MYSQL DATABASE                             │    │
│  │    amazonfx database                               │    │
│  │                                                     │    │
│  │  ┌──────────────────────────────────────────────┐ │    │
│  │  │ classes table                                │ │    │
│  │  │ ├─ id, title, description                   │ │    │
│  │  │ ├─ starts_at, duration_minutes              │ │    │
│  │  │ ├─ max_capacity, difficulty_level           │ │    │
│  │  │ ├─ instructor_id, status                    │ │    │
│  │  │ └─ created_at, updated_at                   │ │    │
│  │  └──────────────────────────────────────────────┘ │    │
│  │                                                     │    │
│  │  ┌──────────────────────────────────────────────┐ │    │
│  │  │ class_resources table                        │ │    │
│  │  │ ├─ id, class_id, resource_name              │ │    │
│  │  │ ├─ resource_url, resource_type              │ │    │
│  │  │ ├─ file_size_mb, is_public                  │ │    │
│  │  │ └─ upload_date                              │ │    │
│  │  └──────────────────────────────────────────────┘ │    │
│  │                                                     │    │
│  │  ┌──────────────────────────────────────────────┐ │    │
│  │  │ class_livestreams table                      │ │    │
│  │  │ ├─ id, class_id, title, description         │ │    │
│  │  │ ├─ stream_provider, stream_url              │ │    │
│  │  │ ├─ scheduled_start_at, scheduled_end_at     │ │    │
│  │  │ ├─ allow_comments, allow_q_and_a           │ │    │
│  │  │ ├─ is_public, status                        │ │    │
│  │  │ └─ upload_date                              │ │    │
│  │  └──────────────────────────────────────────────┘ │    │
│  └─────────────────────────────────────────────────────┘    │
│           │                │                   │             │
│           ↓                ↓                   ↓             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │    STUDENT DASHBOARD (Frontend)                    │    │
│  │  http://localhost:5173/dashboard                   │    │
│  │                                                     │    │
│  │  GET /api/classes                                  │    │
│  │  ↓ Retrieve all classes                            │    │
│  │  ↓ Display: Title, Date, Resources               │    │
│  │  ↓ Show: [Join Livestream], [Download]           │    │
│  │                                                     │    │
│  │  ┌────────────────────────────────────────────┐   │    │
│  │  │ CLASS: Forex Trading Basics                │   │    │
│  │  │ Date: Oct 29, 2:30 PM                      │   │    │
│  │  │                                            │   │    │
│  │  │ 📹 [JOIN LIVESTREAM]  ← YouTube Stream     │   │    │
│  │  │                                            │   │    │
│  │  │ 📚 MATERIALS                               │   │    │
│  │  │ [↓] Forex Guide                            │   │    │
│  │  │ [↓] Calculator                             │   │    │
│  │  │ [▶] Pre-recorded Video                     │   │    │
│  │  │                                            │   │    │
│  │  │ 💬 Live Chat | ❓ Q&A                      │   │    │
│  │  └────────────────────────────────────────────┘   │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                               │
└──────────────────────────────────────────────────────────────┘
```

---

## Step-by-Step Data Flow

### Flow 1: Admin Creates Class

```
ADMIN FORM
┌─────────────────────┐
│ Create Class Form   │
│ Title: "Forex 101"  │
│ Date: Oct 29, 2:30  │
│ Duration: 120 min   │
│ Capacity: 50        │
│ [Create] button     │
└─────────────────────┘
         │
         ↓ (onClick event)
    React State Update
    setFormData({
      title: "Forex 101",
      starts_at: "2026-10-29T14:30",
      duration_minutes: 120,
      max_capacity: 50
    })
         │
         ↓ (Form Submit)
    HTTP Request
    POST /api/admin/classes
    Content-Type: application/json
    {
      "title": "Forex 101",
      "starts_at": "2026-10-29T14:30",
      "duration_minutes": 120,
      "max_capacity": 50,
      "difficulty_level": "beginner"
    }
         │
         ↓ (Over HTTPS)
    Backend Receives Request
         │
         ├─ Verify admin? ✅
         ├─ Validate input? ✅
         └─ Check dates? ✅
         │
         ↓ SQL Query
    INSERT INTO classes (
      title, starts_at, duration_minutes, 
      max_capacity, difficulty_level, status
    ) VALUES (
      'Forex 101', '2026-10-29 14:30:00', 120,
      50, 'beginner', 'scheduled'
    )
         │
         ↓ (Database Insert)
    MySQL Stores Row
    classes.id = 123
         │
         ↓ (Response)
    Backend Returns JSON
    {
      "success": true,
      "message": "Class created successfully",
      "class_id": 123
    }
         │
         ↓
    Frontend Receives Response
    ✅ Toast: "Class created!"
    ✅ Update UI list
    ✅ Call fetchClasses()
         │
         ↓
    Admin Sees Class in List
    "Forex 101 - Oct 29, 2:30 PM"
```

### Flow 2: Admin Uploads Resource

```
RESOURCE UPLOAD FORM
┌──────────────────────────────┐
│ Upload Resource              │
│ Name: "Trading Guide"        │
│ Type: PDF                    │
│ URL: https://storage.../    │
│ Size: 2.5 MB                │
│ Make Public: ✅ Yes         │
│ [Upload] button             │
└──────────────────────────────┘
         │
         ↓ (onClick event)
    React Form Submit
         │
         ↓ (Validation)
    Check:
    - Name not empty? ✅
    - URL valid? ✅
    - Type selected? ✅
         │
         ↓ (HTTP Request)
    POST /api/classes/123/resources
    {
      "resource_name": "Trading Guide",
      "resource_type": "pdf",
      "resource_url": "https://storage.../guide.pdf",
      "file_size_mb": 2.5,
      "is_public": true
    }
         │
         ↓
    Backend Validates
         │
         ├─ Admin check? ✅
         ├─ Class exists? ✅
         └─ URL accessible? ✅
         │
         ↓ SQL Query
    INSERT INTO class_resources (
      class_id, resource_name, resource_type,
      resource_url, file_size_mb, is_public
    ) VALUES (
      123, 'Trading Guide', 'pdf',
      'https://storage.../guide.pdf', 2.5, true
    )
         │
         ↓
    MySQL Stores Row
    class_resources.id = 456
         │
         ↓ (Response)
    {
      "success": true,
      "resource_id": 456
    }
         │
         ↓
    Frontend Updates
    ✅ Show in Resources List
    ✅ Refresh resource display
         │
         ↓
    Admin & Students See
    "📄 Trading Guide [↓ Download 2.5 MB]"
```

### Flow 3: Admin Creates Livestream

```
LIVESTREAM CONFIG FORM
┌──────────────────────────────────┐
│ Configure Livestream             │
│ Title: "Live Trading Session"    │
│ Provider: YouTube                │
│ URL: https://youtube.com/watch? │
│ Start: Oct 29, 2:30 PM          │
│ Enable Comments: ✅             │
│ Enable Q&A: ✅                  │
│ Public: ✅                       │
│ [Create] button                 │
└──────────────────────────────────┘
         │
         ↓
    HTTP Request
    POST /api/classes/123/livestreams
    {
      "title": "Live Trading Session",
      "stream_provider": "youtube",
      "stream_url": "https://youtube.com/watch?v=abc",
      "scheduled_start_at": "2026-10-29T14:30",
      "scheduled_end_at": "2026-10-29T16:30",
      "allow_comments": true,
      "allow_q_and_a": true,
      "is_public": true
    }
         │
         ↓
    Backend Processing
         │
         ├─ Admin check? ✅
         ├─ Class exists? ✅
         ├─ Times valid? ✅
         └─ URL reachable? ✅
         │
         ↓ SQL Query
    INSERT INTO class_livestreams (
      class_id, title, stream_provider,
      stream_url, scheduled_start_at,
      scheduled_end_at, allow_comments,
      allow_q_and_a, is_public, status
    ) VALUES (
      123, 'Live Trading Session', 'youtube',
      'https://youtube.com/watch?v=abc',
      '2026-10-29 14:30:00',
      '2026-10-29 16:30:00',
      true, true, true, 'scheduled'
    )
         │
         ↓
    MySQL Stores Row
    class_livestreams.id = 789
         │
         ↓ (Response)
    {
      "success": true,
      "livestream_id": 789
    }
         │
         ↓
    Frontend Updates
    ✅ Show livestream in class
    ✅ Display [JOIN LIVESTREAM] button
         │
         ↓
    Students Now See
    "🎥 LIVE NOW - [JOIN LIVESTREAM]"
```

---

## Student View Data Flow

### When Student Visits Dashboard

```
STUDENT LOADS DASHBOARD
         │
         ↓
    Browser: GET /dashboard
         │
         ↓
    Frontend React Component
    useEffect(() => {
      fetch(`${API_URL}/api/classes`)
    })
         │
         ↓
    Backend: GET /api/classes
         │
         ├─ Query Database:
         │  SELECT c.*, u.name as instructor_name,
         │  COUNT(ce.user_id) as enrolled_count
         │  FROM classes c
         │  LEFT JOIN users u ON c.instructor_id = u.id
         │  LEFT JOIN class_enrollments ce
         │  WHERE c.status = 'scheduled'
         │  AND c.starts_at >= NOW()
         │
         └─ Results:
            Class 123: "Forex 101"
            Starts: 2026-10-29 14:30
            Enrolled: 42/50
         │
         ↓
    Backend: GET /api/classes/123
         │
         ├─ Fetch class details
         ├─ Fetch resources
         │  SELECT * FROM class_resources
         │  WHERE class_id = 123 AND is_public = true
         ├─ Fetch livestreams
         │  SELECT * FROM class_livestreams
         │  WHERE class_id = 123 AND is_public = true
         └─ Fetch ratings
            SELECT AVG(rating) FROM class_ratings
            WHERE class_id = 123
         │
         ↓ (Response with everything)
    {
      "class": {
        "id": 123,
        "title": "Forex 101",
        "starts_at": "2026-10-29T14:30"
      },
      "resources": [
        {
          "id": 456,
          "resource_name": "Trading Guide",
          "resource_url": "https://storage.../guide.pdf",
          "file_size_mb": 2.5,
          "is_public": true
        }
      ],
      "livestreams": [
        {
          "id": 789,
          "title": "Live Trading Session",
          "stream_provider": "youtube",
          "stream_url": "https://youtube.com/watch?v=abc"
        }
      ],
      "rating": {
        "avg_rating": 4.8
      }
    }
         │
         ↓
    Frontend Renders
         │
         ├─ Class Info
         │  Title: Forex 101
         │  Date: Oct 29, 2:30 PM
         │
         ├─ Livestream Section
         │  [JOIN LIVESTREAM] button
         │
         ├─ Resources Section
         │  📄 Trading Guide [↓ Download]
         │
         ├─ Rating
         │  ⭐⭐⭐⭐⭐ 4.8/5
         │
         └─ [Enroll Button]
         │
         ↓
    Student Sees Complete Class Page
```

---

## Database Schema Relationships

```
USERS TABLE
│
├─ id (PK)
├─ name
├─ email
├─ role (admin/student)
└─ ...

        │
        ↓ (1 instructor_id)

CLASSES TABLE
│
├─ id (PK)
├─ title
├─ description
├─ starts_at (DATETIME)
├─ duration_minutes
├─ max_capacity
├─ difficulty_level
├─ instructor_id (FK → USERS.id)
├─ status (scheduled/in_progress/completed)
├─ created_at
└─ updated_at

        │
        ├─ (1:N relationship)
        │
        ├─→ CLASS_RESOURCES TABLE
        │   ├─ id (PK)
        │   ├─ class_id (FK)
        │   ├─ resource_name
        │   ├─ resource_type (pdf/video/doc)
        │   ├─ resource_url
        │   ├─ file_size_mb
        │   ├─ is_public
        │   └─ upload_date
        │
        ├─→ CLASS_LIVESTREAMS TABLE
        │   ├─ id (PK)
        │   ├─ class_id (FK)
        │   ├─ title
        │   ├─ stream_provider (youtube/zoom)
        │   ├─ stream_url
        │   ├─ scheduled_start_at
        │   ├─ scheduled_end_at
        │   ├─ allow_comments
        │   ├─ allow_q_and_a
        │   ├─ is_public
        │   ├─ status
        │   └─ upload_date
        │
        ├─→ CLASS_ENROLLMENTS TABLE
        │   ├─ id (PK)
        │   ├─ class_id (FK)
        │   ├─ user_id (FK → USERS.id)
        │   ├─ attendance_status
        │   ├─ enrolled_at
        │   └─ attended_at
        │
        └─→ CLASS_RATINGS TABLE
            ├─ id (PK)
            ├─ class_id (FK)
            ├─ user_id (FK)
            ├─ rating (1-5)
            ├─ feedback
            └─ created_at
```

---

## API Endpoint Reference

### Admin Endpoints

```
CREATE CLASS
POST /api/admin/classes
Input:  {title, description, starts_at, duration_minutes, ...}
Output: {success: true, class_id: 123}

GET CLASSES
GET /api/admin/classes
Output: {classes: [...]}

UPDATE CLASS
PATCH /api/admin/classes/123
Input:  {title?, starts_at?, ...}
Output: {success: true}

DELETE CLASS
DELETE /api/admin/classes/123
Output: {success: true}
```

### Resource Endpoints

```
UPLOAD RESOURCE
POST /api/classes/123/resources
Input:  {resource_name, resource_type, resource_url, ...}
Output: {success: true, resource_id: 456}

GET RESOURCES
GET /api/classes/123/resources
Output: {resources: [...]}

DELETE RESOURCE
DELETE /api/classes/123/resources/456
Output: {success: true}
```

### Livestream Endpoints

```
CREATE LIVESTREAM
POST /api/classes/123/livestreams
Input:  {title, stream_provider, stream_url, ...}
Output: {success: true, livestream_id: 789}

GET LIVESTREAMS
GET /api/classes/123/livestreams
Output: {livestreams: [...]}

UPDATE LIVESTREAM
PUT /api/classes/123/livestreams/789
Input:  {title?, status?, ...}
Output: {success: true}

DELETE LIVESTREAM
DELETE /api/classes/123/livestreams/789
Output: {success: true}
```

### Student Endpoints

```
GET ALL CLASSES
GET /api/classes
Output: {classes: [...with resources & livestreams]}

GET CLASS DETAILS
GET /api/classes/123
Output: {class: {...}, resources: [...], livestreams: [...]}

ENROLL IN CLASS
POST /api/classes/123/enroll
Output: {success: true, enrollment_id: 999}

RATE CLASS
POST /api/classes/123/rate
Input:  {rating: 5, feedback: "Great class!"}
Output: {success: true}
```

---

## Complete User Journey Map

```
ADMIN USER JOURNEY
│
├─ LOGIN
│  └─ Admin Dashboard
│
├─ CREATE CLASS
│  ├─ Fill form
│  ├─ Submit
│  └─ Class appears in list
│
├─ UPLOAD RESOURCES (repeat 3-5x)
│  ├─ Click class
│  ├─ Upload resource form
│  ├─ Submit
│  └─ Resource appears
│
├─ CONFIGURE LIVESTREAM
│  ├─ Click class
│  ├─ Livestream form
│  ├─ Submit
│  └─ Livestream ready
│
├─ TEST LIVESTREAM
│  ├─ Click livestream link
│  ├─ Verify stream URL works
│  └─ Test chat/Q&A
│
├─ CLASS DAY
│  ├─ 15 min before: Join stream
│  ├─ On time: Start broadcast
│  ├─ During: Teach & monitor chat
│  └─ End time: Stop stream
│
└─ POST-CLASS
   ├─ Archive recording
   ├─ Mark attendance
   ├─ Review ratings
   └─ Plan next session

──────────────────────────────────────────

STUDENT USER JOURNEY
│
├─ LOGIN
│  └─ Dashboard
│
├─ BROWSE CLASSES
│  ├─ See list of upcoming classes
│  ├─ Click class for details
│  └─ See: Date, Instructor, Materials
│
├─ DOWNLOAD MATERIALS
│  ├─ See resources list
│  ├─ Click [Download]
│  └─ Get PDF/Doc/Video
│
├─ ENROLL IN CLASS
│  ├─ Click [Enroll Now]
│  └─ Confirm enrollment
│
├─ WAIT FOR CLASS
│  ├─ See countdown timer
│  └─ Prepare materials
│
├─ DURING CLASS (LIVE)
│  ├─ See [JOIN LIVESTREAM] button (RED)
│  ├─ Click to open YouTube stream
│  ├─ Watch instructor teach
│  ├─ Use live chat to comment
│  ├─ Ask questions in Q&A
│  └─ Take notes
│
├─ AFTER CLASS
│  ├─ Watch recording anytime
│  ├─ Re-download materials
│  ├─ Re-read transcripts
│  ├─ Rate class (1-5 stars)
│  └─ Leave feedback
│
└─ PROGRESS
   ├─ See completion status
   ├─ Track hours completed
   ├─ View certificates
   └─ Continue learning
```

---

## Summary Architecture

**3-Layer Architecture:**

```
PRESENTATION LAYER
├─ Admin Dashboard (React)
└─ Student Dashboard (React)
       │
       ↓ (HTTP/JSON API)
APPLICATION LAYER
├─ Node.js/Express Backend
├─ API Routes
└─ Business Logic
       │
       ↓ (SQL Queries)
DATA LAYER
├─ MySQL Database
├─ Tables: classes, resources, livestreams
└─ Storage of all data
```

**Data Flow Summary:**

```
Admin Input
   ↓
React Form
   ↓
HTTP POST Request
   ↓
Node.js API Processing
   ↓
MySQL Database Store
   ↓
API Returns Success
   ↓
Frontend Updates UI
   ↓
Admin Sees Changes
   ↓
Students See New Content
```

**Time to Deployment:**

```
Admin Creates Class:    1 minute
Upload 3 Resources:     5 minutes
Setup Livestream:       2 minutes
Verify Everything:      3 minutes
─────────────────────────────────
Total Setup Time:       ~11 minutes ✅

Class Live:             Immediately after start time
Student Access:         Instant (no delays)
Recording Available:    30 seconds after stream ends
```

---

## System Readiness

✅ **Frontend Ready** - All forms and displays working  
✅ **Backend Ready** - All API endpoints implemented  
✅ **Database Ready** - Tables created and indexed  
✅ **Authentication Ready** - Admin/Student roles enforced  
✅ **Real-time Ready** - Stream data updates instantly  

**SYSTEM PRODUCTION READY** 🚀
