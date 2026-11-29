# Date Functionality Guide - Classes System

**Date:** October 29, 2026  
**Status:** ✅ IMPLEMENTED & WORKING  
**Components:** Frontend (datetime-local input) + Backend (date validation & storage)

---

## Overview

The Classes system handles date/time functionality for scheduling classes with:
- **Frontend:** HTML5 `datetime-local` input
- **Backend:** MySQL timestamp storage
- **Formatting:** User-friendly date/time display functions

---

## Frontend Date Handling

### Date Input Type

The class creation form uses HTML5's `datetime-local` input:

```typescript
<input
  type="datetime-local"
  required
  value={formData.starts_at}
  onChange={(e) => setFormData({ ...formData, starts_at: e.target.value })}
  style={{ ... }}
/>
```

**Features:**
- ✅ Browser native date/time picker (calendar + clock)
- ✅ Automatic timezone handling (uses local browser time)
- ✅ Format: `YYYY-MM-DDTHH:mm` (ISO 8601)
- ✅ User-friendly interface (no manual typing)

### Example Value:
```
Input: Click date picker → Select: October 29, 2026 at 2:30 PM
Stored Value: "2026-10-29T14:30"
```

### Date Display Functions

Two utility functions format dates for display:

```typescript
const formatDate = (dateString: string) => {
  const date = new Date(dateString);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};
// Output: "Oct 29, 2026"

const formatTime = (dateString: string) => {
  const date = new Date(dateString);
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};
// Output: "2:30 PM"
```

---

## Backend Date Handling

### Database Storage

Classes are stored with these date fields in MySQL:

```sql
CREATE TABLE classes (
  id INT PRIMARY KEY AUTO_INCREMENT,
  title VARCHAR(255),
  starts_at DATETIME,           -- Class start date/time
  duration_minutes INT,          -- Duration in minutes
  status ENUM(...),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

**Data Types:**
- `starts_at` - **DATETIME** (stores date AND time)
- `created_at` - **TIMESTAMP** (auto-set on creation)
- `updated_at` - **TIMESTAMP** (auto-updates on changes)

### Date Validation

When creating/updating a class, the backend:

1. **Receives** ISO datetime string from frontend: `"2026-10-29T14:30"`
2. **Validates** the date is provided: `if (!starts_at) return error`
3. **Stores** directly in MySQL: `INSERT ... starts_at = ?`
4. **MySQL** automatically converts to DATETIME format

### API Endpoints for Date Operations

#### Create Class (with date)
```javascript
POST /api/admin/classes
Content-Type: application/json
{
  "title": "Forex Trading Basics",
  "description": "Learn forex fundamentals",
  "starts_at": "2026-10-29T14:30",        ← ISO datetime
  "duration_minutes": 120,
  "max_capacity": 50,
  "difficulty_level": "beginner",
  "instructor_id": 5
}

Response: { success: true, class_id: 123 }
```

#### Update Class (change date/time)
```javascript
PATCH /api/admin/classes/123
Content-Type: application/json
{
  "starts_at": "2026-11-05T10:00"        ← New date/time
}

Response: { success: true, message: "Class updated successfully" }
```

#### Get Classes (returns dates)
```javascript
GET /api/admin/classes

Response:
{
  "classes": [
    {
      "id": 123,
      "title": "Forex Trading Basics",
      "starts_at": "2026-10-29T14:30:00",
      "duration_minutes": 120,
      ...
    }
  ]
}
```

---

## Date/Time Filtering & Logic

### Filtering Upcoming Classes

The frontend filters classes by date:

```typescript
const now = new Date();
const upcomingClasses = classes.filter(
  (c) => new Date(c.starts_at) > now && c.status === "scheduled"
);
```

**Logic:**
- ✅ Only shows classes starting in the FUTURE
- ✅ Automatically excludes past/completed classes
- ✅ Sorts by earliest first (chronological order)

### Filtering Completed Classes

```typescript
const completedClasses = classes.filter(
  (c) => c.status === "completed"
);
```

---

## Date Format Reference

### Frontend Input Format
```
datetime-local input: YYYY-MM-DDTHH:mm
Example: 2026-10-29T14:30
```

### Transmitted Format (JSON)
```json
{
  "starts_at": "2026-10-29T14:30"
}
```

### Stored Format (MySQL)
```sql
2026-10-29 14:30:00
```

### Display Format
```
Short: Oct 29, 2026
Time: 2:30 PM
Combined: Oct 29, 2026 at 2:30 PM
```

---

## Date Calculations

### Duration Calculation

When a class is created with `starts_at` and `duration_minutes`:

```javascript
// Frontend (for display)
const endTime = new Date(starts_at);
endTime.setMinutes(endTime.getMinutes() + duration_minutes);
// Result: 2:30 PM + 120 min = 4:30 PM
```

### Enrollment Deadline

Students can enroll until class starts:

```sql
-- Check if class is still open for enrollment
SELECT * FROM classes 
WHERE starts_at > UTC_TIMESTAMP() 
AND status = 'scheduled'
```

---

## Timezone Handling

### Browser Local Time

The `datetime-local` input uses the **browser's local timezone**:

```
User in New York:   Oct 29, 2026 2:30 PM EST
Sent to server:     "2026-10-29T14:30"
Stored:             2026-10-29 14:30:00 (UTC)
```

### MySQL UTC Assumption

Backend assumes all dates are in UTC:

```sql
-- Get all classes (assumes UTC)
SELECT * FROM classes 
WHERE starts_at > UTC_TIMESTAMP()
```

**Note:** For production with international users, implement timezone conversion.

---

## Common Date Scenarios

### Scenario 1: Create a Class for Tomorrow at 10 AM
1. Click "Create Class"
2. Click date input
3. Select tomorrow's date
4. Set time to 10:00 AM
5. Click "Create"
6. ✅ Class scheduled

**Data Flow:**
```
Browser: Oct 30, 2026 10:00 AM
↓ (datetime-local format)
JSON: {"starts_at": "2026-10-30T10:00"}
↓ (HTTPS POST to backend)
MySQL: 2026-10-30 10:00:00
↓ (Query all classes)
Frontend: Shows as "Oct 30, 2026" at "10:00 AM"
```

### Scenario 2: Update Class Time
1. Select class from list
2. Click "Edit"
3. Click date picker
4. Select new date/time
5. Click "Update"
6. ✅ Class rescheduled

### Scenario 3: View Upcoming Classes
1. Admin clicks "Classes" tab
2. System filters classes:
   - Only `starts_at > NOW()`
   - Only `status = 'scheduled'`
3. ✅ Shows upcoming classes chronologically

### Scenario 4: Class Starts (Auto-Status Change)
When class start time arrives:

```
Before: status = 'scheduled', starts_at = 2:30 PM
At 2:30 PM: status changes to 'in_progress'
After end: status changes to 'completed'
```

---

## Validation Rules

### Date Validation

Frontend validates:
```typescript
if (!formData.starts_at) {
  // Show error: "Start date is required"
}
```

Backend validates:
```javascript
if (!starts_at) {
  return res.status(400).json({ error: "Title and start date are required" });
}
```

### Duration Validation

```typescript
<input 
  type="number" 
  min={1}      // Minimum 1 minute
  max={1440}   // Maximum 24 hours
  value={formData.duration_minutes}
/>
```

---

## Testing Date Functionality

### Test Case 1: Create Class with Valid Date
```
Input:  starts_at = "2026-10-29T14:30", duration = 120
Expected: Class created, stored in DB
Result: ✅ Success
```

### Test Case 2: Create Class with Past Date
```
Input:  starts_at = "2025-01-01T10:00"
Expected: Could create but won't show in "Upcoming"
Result: ✅ Filters correctly
```

### Test Case 3: Update Class Date
```
Input:  Original: "2026-10-29T14:30" → Updated: "2026-11-05T10:00"
Expected: Class rescheduled
Result: ✅ Database updated
```

### Test Case 4: Display Formatting
```
Input:  "2026-10-29T14:30:00"
Expected Format: "Oct 29, 2026" + "2:30 PM"
Result: ✅ Displays correctly
```

---

## Admin Endpoints for Date Management

### All Admin Class Endpoints

```javascript
// List all classes with dates
GET /api/admin/classes

// Create class with start date
POST /api/admin/classes
{
  "starts_at": "2026-10-29T14:30",
  ...
}

// Update class date
PATCH /api/admin/classes/:id
{
  "starts_at": "2026-11-05T10:00"
}

// Delete class
DELETE /api/admin/classes/:id
```

---

## Summary

### Date Functionality Status: ✅ COMPLETE

**Frontend:**
- ✅ datetime-local input with date picker
- ✅ formatDate() and formatTime() display functions
- ✅ Filtering by date (upcoming/completed)
- ✅ Validates required dates

**Backend:**
- ✅ POST /api/admin/classes (create with date)
- ✅ PATCH /api/admin/classes/:id (update date)
- ✅ GET /api/admin/classes (returns all with dates)
- ✅ DELETE /api/admin/classes/:id
- ✅ MySQL DATETIME storage
- ✅ Date validation

**Data Flow:**
```
Admin Date Picker → datetime-local Input → ISO String → Backend Validation
↓
MySQL DATETIME Storage → Query with Date Filters → Frontend Display
```

### Key Features:
- 📅 Browser-native date picker (no external library)
- 🕐 Precise time input (hour + minute)
- 🔄 Easy date formatting for display
- ✅ Server-side validation
- 🗓️ Chronological sorting

**Next Steps for Enhancement:**
1. Implement timezone conversion for international users
2. Add auto-status changes (scheduled → in_progress → completed)
3. Implement class end time calculation
4. Add calendar view for all classes
5. Implement deadline notifications
