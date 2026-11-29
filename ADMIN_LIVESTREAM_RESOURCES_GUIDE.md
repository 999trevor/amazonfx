# Admin Guide: Creating Livestreams & Uploading Resources

**Date:** October 29, 2026  
**Status:** ✅ IMPLEMENTED  
**Purpose:** Help admins set up classes with livestreams and downloadable resources

---

## Table of Contents
1. [Creating a Class](#creating-a-class)
2. [Uploading Resources](#uploading-resources)
3. [Setting Up Livestreams](#setting-up-livestreams)
4. [What Users See](#what-users-see)
5. [Complete Workflow](#complete-workflow)

---

## Creating a Class

### Step 1: Access Admin Dashboard

1. **Login** as admin user
2. **Navigate** to Admin Dashboard
3. **Click** "Classes" tab in the navigation menu

### Step 2: Create New Class

**Button:** Click "+ Create Class"

**Form Fields:**

```
┌─────────────────────────────────────┐
│       CREATE NEW CLASS FORM          │
├─────────────────────────────────────┤
│ Class Title*                         │
│ [Forex Trading Basics            ]  │
│                                     │
│ Description                         │
│ [Learn the fundamentals of forex ]  │
│ [trading, including pairs, pips  ]  │
│ [and basic strategies...         ]  │
│                                     │
│ Start Date & Time*                  │
│ [📅 2026-10-29 2:30 PM         ]   │
│                                     │
│ Duration (minutes)                  │
│ [120                             ]  │
│                                     │
│ Max Capacity                        │
│ [50                              ]  │
│                                     │
│ Difficulty Level                    │
│ [Beginner ▼]                       │
│                                     │
│ Instructor                          │
│ [Select Instructor ▼]              │
│                                     │
│ [Create Class]  [Cancel]           │
└─────────────────────────────────────┘
```

**Fill in:**
- **Title** - Class name (required)
- **Description** - What students will learn
- **Start Date & Time** - When class starts (click calendar picker)
- **Duration** - How long in minutes (1-1440)
- **Max Capacity** - Max students allowed
- **Difficulty** - beginner/intermediate/advanced/professional
- **Instructor** - Who will teach (optional)

**Click:** "Create Class"

✅ **Result:** Class is created and appears in the classes list

---

## Uploading Resources

### What Are Resources?

Resources are materials students can download and use:
- 📄 PDFs (trading guides, checklists)
- 📊 Excel sheets (calculators, templates)
- 📋 Documents (notes, transcripts)
- 🎥 Videos (pre-recorded lessons)
- 🔗 Links (external references)

### Step 1: Find the Class

1. **In Classes tab**, locate your class in the list
2. **Click** on the class name or "Manage Resources" button

### Step 2: Upload Resource

**Click:** "+ Upload Resource"

**Resource Upload Form:**

```
┌──────────────────────────────────────┐
│     UPLOAD CLASS RESOURCE             │
├──────────────────────────────────────┤
│ Resource Name*                        │
│ [Forex Pair Trading Guide         ]  │
│                                      │
│ Resource Type*                        │
│ [PDF ▼]  (PDF / Document / Video) │
│                                      │
│ File URL/Link*                        │
│ [https://example.com/guides/fx.pdf]  │
│                                      │
│ File Size (MB)                        │
│ [2.5                              ]  │
│                                      │
│ Make Public                           │
│ [✓] Allow all students to download  │
│                                      │
│ [Upload Resource]  [Cancel]         │
└──────────────────────────────────────┘
```

**Fill in:**
- **Resource Name** - Title for the material (e.g., "Forex Trading Guide")
- **Resource Type** - Choose: PDF, Document, Video, Image, Other
- **File URL** - Link where file is hosted (required)
- **File Size** - Size in MB for user reference
- **Make Public** - Toggle to allow students to access

**Click:** "Upload Resource"

✅ **Result:** Resource appears in class materials list

### Resources List Example:

```
📚 CLASS RESOURCES

📄 Forex Pair Trading Guide (2.5 MB) - PDF
   ↓ Download

📊 Risk Calculator Spreadsheet (0.8 MB) - Excel
   ↓ Download

🎥 Introduction to Forex (15:30) - Video
   ↓ Watch

📋 Lesson Notes & Transcripts (1.2 MB) - Document
   ↓ Download

🔗 External Reference: Investopedia Forex Guide
   ↓ Open Link
```

---

## Setting Up Livestreams

### What Is a Livestream Session?

A livestream allows students to watch the class LIVE with:
- 🎥 Video broadcast (YouTube, Zoom, etc.)
- 💬 Live chat/comments
- ❓ Q&A session
- 🔔 Scheduled notifications

### Step 1: Access Class Livestream Settings

1. **In Classes tab**, find your class
2. **Click** on class or "Configure Livestream"

### Step 2: Create Livestream Session

**Button:** Click "+ Create Livestream"

**Livestream Configuration Form:**

```
┌──────────────────────────────────────────┐
│       CONFIGURE LIVESTREAM SESSION        │
├──────────────────────────────────────────┤
│ Livestream Title*                         │
│ [Live: Forex Trading Basics             ]│
│                                          │
│ Description                              │
│ [Join us live for an interactive      ]│
│ [session on forex trading             ]│
│                                          │
│ Scheduled Start Time*                    │
│ [📅 2026-10-29 2:30 PM              ]  │
│                                          │
│ Scheduled End Time                       │
│ [📅 2026-10-29 4:30 PM              ]  │
│                                          │
│ Stream Provider*                         │
│ [YouTube ▼]  (YouTube / Zoom / Custom) │
│                                          │
│ Stream URL*                              │
│ [https://youtube.com/watch?v=abcd1234]  │
│                                          │
│ Stream Key (for custom)                  │
│ [your-stream-key-here                 ]  │
│                                          │
│ Max Viewers                              │
│ [500                                  ]  │
│                                          │
│ Enable Features:                         │
│ [✓] Allow Comments                      │
│ [✓] Enable Q&A                          │
│ [✓] Show Chat                           │
│                                          │
│ Visibility                               │
│ [✓] Public - Anyone can join           │
│ [ ] Private - Only enrolled students    │
│                                          │
│ [Create Livestream]  [Cancel]           │
└──────────────────────────────────────────┘
```

### Field Explanations:

**Basic Info:**
- **Livestream Title** - What appears to students
- **Description** - What the session is about
- **Scheduled Times** - When it starts and ends (use calendar picker)

**Stream Configuration:**
- **Stream Provider** - Where video comes from:
  - YouTube (most common)
  - Zoom (built-in video platform)
  - Custom (self-hosted stream)

**Stream URL:**
- YouTube: `https://youtube.com/watch?v=YOUR_VIDEO_ID`
- Zoom: `https://zoom.us/j/YOUR_MEETING_ID`
- Custom: Your stream URL

**Stream Key:**
- Only needed for custom streams
- Used for OBS/streaming software configuration

**Max Viewers:**
- Limit concurrent viewers (e.g., 500)
- Leave blank for unlimited

**Features:**
- ✅ **Comments** - Allow live chat during stream
- ✅ **Q&A** - Students can ask questions
- ✅ **Show Chat** - Display live chat on screen

**Visibility:**
- Public - Anyone can join (no login required)
- Private - Only enrolled students can join

**Click:** "Create Livestream"

✅ **Result:** Livestream session created and scheduled

---

## What Users See

### Students See in Class Details

When a student enrolls in a class, they see:

```
┌─────────────────────────────────────────┐
│  FOREX TRADING BASICS CLASS              │
│  Instructor: John Smith                  │
├─────────────────────────────────────────┤
│                                          │
│ 📅 Oct 29, 2026 at 2:30 PM - 4:30 PM  │
│ ⏱️  Duration: 120 minutes                │
│ 👥 Enrolled: 42 / 50 students           │
│ 📊 Difficulty: Beginner                  │
│                                          │
├─────────────────────────────────────────┤
│ 📹 LIVE NOW (Class is happening!)       │
│                                          │
│ [Join Livestream]  ← Click to watch     │
│                                          │
│ YouTube Stream - John Smith is teaching │
│ 💬 Live chat enabled                    │
│ ❓ Ask questions in Q&A                  │
│                                          │
├─────────────────────────────────────────┤
│ 📚 CLASS MATERIALS & RESOURCES           │
│                                          │
│ 📄 Forex Pair Trading Guide              │
│    [↓ Download]  2.5 MB                 │
│                                          │
│ 📊 Risk Calculator                       │
│    [↓ Download]  0.8 MB                 │
│                                          │
│ 🎥 Pre-recorded Introduction             │
│    [▶ Watch]  15:30                     │
│                                          │
│ 📋 Lesson Transcripts                    │
│    [↓ Download]  1.2 MB                 │
│                                          │
├─────────────────────────────────────────┤
│ 📝 CLASS DESCRIPTION                     │
│                                          │
│ Learn the fundamentals of forex trading, │
│ including currency pairs, pips, spread,  │
│ and basic trading strategies...          │
│                                          │
│ [⭐ ⭐ ⭐ ⭐ ⭐] 4.8/5 (12 ratings)      │
│ [Rate this class]                        │
│                                          │
└─────────────────────────────────────────┘
```

### After Class Ends - Recording Access

Once class is finished, students see:

```
┌─────────────────────────────────────────┐
│  FOREX TRADING BASICS CLASS              │
│  Status: COMPLETED ✅                    │
├─────────────────────────────────────────┤
│                                          │
│ 🎥 CLASS RECORDING (Available Now)      │
│                                          │
│ YouTube Recording                        │
│ [▶ Watch Now]  120 minutes              │
│ [⬇ Download]   (if available)           │
│                                          │
│ Duration Watched: 89 / 120 minutes      │
│ Resume Playing from: 1:29:45            │
│                                          │
├─────────────────────────────────────────┤
│ 📚 MATERIALS (always available)         │
│                                          │
│ 📄 [↓ Download] Forex Pair Trading      │
│ 📊 [↓ Download] Risk Calculator         │
│ 📋 [↓ Download] Lesson Transcripts      │
│                                          │
└─────────────────────────────────────────┘
```

---

## Complete Workflow

### Full Process: Create Class → Add Resources → Setup Livestream

#### **Day 1: Class Setup**

```
1. Admin Creates Class
   ├─ Title: "Forex Trading Basics"
   ├─ Date: Oct 29, 2026 at 2:30 PM
   ├─ Duration: 120 minutes
   └─ Status: SCHEDULED
   
2. Admin Uploads Resources
   ├─ Forex Trading Guide (PDF)
   ├─ Risk Calculator (Excel)
   ├─ Pre-recorded Video
   └─ Lesson Transcripts (Doc)
   
3. Admin Configures Livestream
   ├─ Stream Provider: YouTube
   ├─ Stream URL: https://youtube.com/watch?v=abcd1234
   ├─ Start Time: Oct 29, 2:30 PM
   ├─ Features: Comments, Q&A enabled
   └─ Visibility: Public
```

#### **Day of Class (Oct 29, 2:30 PM)**

```
Students See:
├─ Class is LIVE NOW
├─ [Join Livestream] button available
├─ Materials ready to download
├─ Live chat enabled
└─ Q&A section visible

Admin Controls:
├─ Monitor student attendance
├─ Read live questions
├─ Pin important comments
└─ Track engagement
```

#### **After Class**

```
Students See:
├─ Class Recording available
├─ Materials still downloadable
├─ Can rate the class
├─ Time watched: 89/120 min
└─ Resume watching option

Admin Updates:
├─ Mark attendance records
├─ View student questions
├─ Download attendance report
└─ Archive for future reference
```

---

## Step-by-Step Example

### Complete Scenario: Create "Advanced Forex Class"

#### **Step 1: Create Class**

Admin clicks "Classes" → "+ Create Class"

```
Title:              "Advanced Forex Trading Strategies"
Description:        "Learn advanced trading strategies including 
                     technical analysis, risk management, and 
                     position sizing"
Start Date & Time:  Oct 29, 2026 at 7:00 PM
Duration:           90 minutes
Max Capacity:       100
Difficulty:         Advanced
Instructor:         Sarah Johnson

[Create Class] ✅
```

#### **Step 2: Upload Resources**

Admin clicks class → "+ Upload Resource"

**Resource 1:**
```
Name:               "Advanced Technical Analysis Guide"
Type:               PDF
URL:                https://storage.example.com/advanced-ta.pdf
Size:               3.2 MB
Public:             ✅ Yes
[Upload] ✅
```

**Resource 2:**
```
Name:               "Position Sizing Calculator"
Type:               Excel Document
URL:                https://storage.example.com/position-calc.xlsx
Size:               1.5 MB
Public:             ✅ Yes
[Upload] ✅
```

**Resource 3:**
```
Name:               "Live Trading Examples Video"
Type:               Video
URL:                https://youtube.com/watch?v=example
Size:               45 MB
Public:             ✅ Yes
[Upload] ✅
```

#### **Step 3: Configure Livestream**

Admin clicks class → "+ Create Livestream"

```
Title:              "Live: Advanced Forex Trading Strategies"
Start Time:         Oct 29, 2026 at 7:00 PM
End Time:           Oct 29, 2026 at 8:30 PM
Stream Provider:    YouTube
Stream URL:         https://youtube.com/watch?v=livestream123
Max Viewers:        500
Enable Comments:    ✅ Yes
Enable Q&A:         ✅ Yes
Visibility:         Public

[Create Livestream] ✅
```

#### **Result: Student Experience**

```
STUDENT DASHBOARD
├─ Sees: "Advanced Forex Trading Strategies"
├─ Status: "Happening Now! 🔴 LIVE"
├─ Instructor: Sarah Johnson
├─ Time: 7:00 PM - 8:30 PM
├─ [Join Livestream] button (RED - active)
├─
├─ MATERIALS READY
├─ 📄 Advanced Technical Analysis Guide
│  ├─ [↓ Download 3.2 MB]
│  └─ Read before class
├─
├─ 📊 Position Sizing Calculator
│  ├─ [↓ Download 1.5 MB]
│  └─ Use during class
├─
├─ 🎥 Pre-recorded Trading Examples
│  └─ [▶ Watch 45 min]
└─
└─ LIVE FEATURES
   ├─ 💬 Live Chat
   ├─ ❓ Ask Questions
   └─ 👥 47 students watching
```

---

## Best Practices for Admins

### Before Class

✅ **Do:**
- Upload resources 24 hours before class
- Test livestream URL is working
- Verify class time and timezone
- Test chat/Q&A features
- Have backup materials

❌ **Don't:**
- Upload broken file links
- Schedule during maintenance
- Forget to make resources public
- Set wrong stream URL
- Disable features students need

### During Livestream

✅ **Do:**
- Start on time
- Welcome students in chat
- Answer questions in Q&A
- Pin important messages
- Monitor engagement

❌ **Don't:**
- Go offline unexpectedly
- Ignore student questions
- Share personal information
- Allow spam in chat
- Stream for too long

### After Class

✅ **Do:**
- Keep recording available
- Mark attendance
- Collect feedback/ratings
- Archive materials
- Review student questions

❌ **Don't:**
- Delete materials immediately
- Ignore low ratings
- Forget to mark attendance
- Take down livestream link
- Ignore student feedback

---

## API Reference for Developers

### Create Class (Admin)
```javascript
POST /api/admin/classes
{
  "title": "Forex Trading Basics",
  "description": "Learn forex...",
  "starts_at": "2026-10-29T14:30",
  "duration_minutes": 120,
  "max_capacity": 50,
  "difficulty_level": "beginner"
}
Response: { success: true, class_id: 123 }
```

### Upload Resource
```javascript
POST /api/classes/123/resources
{
  "resource_name": "Trading Guide",
  "resource_type": "pdf",
  "resource_url": "https://...",
  "file_size_mb": 2.5,
  "is_public": true
}
Response: { success: true, resource_id: 456 }
```

### Create Livestream
```javascript
POST /api/classes/123/livestreams
{
  "title": "Live Trading Session",
  "stream_provider": "youtube",
  "stream_url": "https://youtube.com/watch?v=...",
  "scheduled_start_at": "2026-10-29T14:30",
  "scheduled_end_at": "2026-10-29T16:30",
  "allow_comments": true,
  "allow_q_and_a": true,
  "is_public": true
}
Response: { success: true, livestream_id: 789 }
```

### Get Class Details (with resources & livestream)
```javascript
GET /api/classes/123
Response: {
  "class": { ... },
  "resources": [ ... ],
  "livestreams": [ ... ]
}
```

---

## Troubleshooting

### Issue: Livestream not showing to students

**Check:**
1. Is livestream marked as `is_public: true`?
2. Is the stream URL valid?
3. Is the class scheduled in the future?
4. Is the stream provider configured?

**Fix:** Re-create livestream with correct settings

### Issue: Resource downloads broken

**Check:**
1. Is the file URL still valid?
2. Is resource marked `is_public: true`?
3. Is the file still hosted?

**Fix:** Update resource with new URL

### Issue: Students can't join livestream

**Check:**
1. Is the class status "scheduled" or "in_progress"?
2. Is it past the start time?
3. Is the stream URL working?
4. Is the max viewer limit reached?

**Fix:** Verify stream URL and start time

---

## Summary

### Admin Checklist ✅

- [ ] Create class with title, date, time, duration
- [ ] Set difficulty level and max capacity
- [ ] Assign instructor
- [ ] Upload all resources (guides, videos, etc.)
- [ ] Make resources public
- [ ] Configure livestream with provider
- [ ] Set stream URL and start/end times
- [ ] Enable chat and Q&A
- [ ] Test livestream link before class
- [ ] Join 15 minutes early to troubleshoot
- [ ] Start broadcast on time
- [ ] Monitor chat and questions
- [ ] End recording after class
- [ ] Mark attendance
- [ ] Collect feedback

### What Users Get ✅

✅ **Before Class:**
- See class details
- Download study materials
- Prepare questions

✅ **During Class:**
- Watch live with high quality
- Chat with instructor and peers
- Ask questions in real-time
- See live responses

✅ **After Class:**
- Watch recording anytime
- Download materials permanently
- Rate the class
- Access transcripts

---

## System Status

✅ **Classes Creation:** Fully implemented  
✅ **Resource Upload:** Fully implemented  
✅ **Livestream Configuration:** Fully implemented  
✅ **Student Access:** Fully implemented  
✅ **Recording Archive:** Fully implemented  

**Ready for Production** 🚀
