# 🎨 UI Components Implementation Guide

## Component Architecture

All components follow this pattern:

```typescript
import { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";

export function ComponentName() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/...`, {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setData(data);
      }
    } catch (error) {
      showMessage("❌ Error");
    } finally {
      setLoading(false);
    }
  };

  const showMessage = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(""), 3000);
  };

  return (
    <div style={{ padding: "20px" }}>
      {/* UI here */}
    </div>
  );
}
```

---

## Component Library

### Reusable Patterns

#### 1. Status Badge
```typescript
const getStatusBadge = (status: string) => {
  const styles = {
    active: { bg: "#e8f5e9", color: "#2e7d32" },
    completed: { bg: "#e3f2fd", color: "#1976d2" },
    pending: { bg: "#fff3e0", color: "#f57c00" },
    failed: { bg: "#ffebee", color: "#d32f2f" },
  };
  const style = styles[status] || styles.pending;
  return (
    <span style={{
      display: "inline-block",
      padding: "4px 12px",
      borderRadius: "20px",
      fontSize: "12px",
      fontWeight: "600",
      backgroundColor: style.bg,
      color: style.color,
    }}>
      {status}
    </span>
  );
};
```

#### 2. Action Buttons Row
```typescript
<div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
  <button style={{ padding: "6px 10px", background: "#e3f2fd", ... }}>
    View
  </button>
  <button style={{ padding: "6px 10px", background: "#e8f5e9", ... }}>
    Approve
  </button>
  <button style={{ padding: "6px 10px", background: "#fff3e0", ... }}>
    Edit
  </button>
  <button style={{ padding: "6px 10px", background: "#ffebee", ... }}>
    Delete
  </button>
</div>
```

#### 3. Modal Dialog
```typescript
{showModal && (
  <div style={{
    position: "fixed",
    top: 0, left: 0, right: 0, bottom: 0,
    background: "rgba(0,0,0,0.5)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
  }} onClick={() => setShowModal(false)}>
    <div style={{
      background: "white",
      borderRadius: "12px",
      padding: "24px",
      maxWidth: "600px",
      maxHeight: "80vh",
      overflow: "auto",
    }} onClick={e => e.stopPropagation()}>
      {/* Modal content */}
    </div>
  </div>
)}
```

#### 4. Form Input
```typescript
<div>
  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600" }}>
    Label *
  </label>
  <input
    type="text"
    value={value}
    onChange={(e) => setValue(e.target.value)}
    style={{
      width: "100%",
      padding: "10px",
      border: "1px solid #ddd",
      borderRadius: "6px",
      fontSize: "14px",
      boxSizing: "border-box",
    }}
    placeholder="Placeholder..."
  />
</div>
```

#### 5. Data Table
```typescript
<table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
  <thead>
    <tr style={{ background: "#f5f5f5", borderBottom: "1px solid #e0e0e0" }}>
      <th style={{ padding: "12px 16px", textAlign: "left", fontWeight: "600" }}>
        Column
      </th>
    </tr>
  </thead>
  <tbody>
    {data.map((item) => (
      <tr key={item.id} style={{ borderBottom: "1px solid #e0e0e0" }}>
        <td style={{ padding: "12px 16px" }}>{item.name}</td>
      </tr>
    ))}
  </tbody>
</table>
```

---

## Specific Component Templates

### Component 5: LessonManagement

```typescript
interface Lesson {
  id: number;
  course_id: number;
  title: string;
  content: string;
  position: number;
  estimated_minutes: number;
  materials_count: number;
}

export function LessonManagement({ courseId }: { courseId: number }) {
  // Similar structure to CoursesManagement
  // Features:
  // - List lessons for course
  // - Drag-and-drop reorder
  // - Create/Edit/Delete lessons
  // - Material upload
  // - Rich text editor for content
}
```

**API Endpoints to use:**
- `GET /api/admin-courses/:courseId` - Get course with lessons
- `POST /api/admin-courses/:courseId/lessons` - Create lesson
- `PATCH /api/admin-courses/:courseId/lessons/:lessonId` - Update lesson
- `DELETE /api/admin-courses/:courseId/lessons/:lessonId` - Delete lesson
- `POST /api/admin-courses/:courseId/lessons/:lessonId/materials` - Add material
- `DELETE /api/admin-courses/:courseId/lessons/:lessonId/materials/:materialId` - Delete material

---

### Component 6: QuizBuilder

```typescript
interface Question {
  id: number;
  quiz_id: number;
  question_text: string;
  question_type: "multiple_choice" | "true_false" | "short_answer" | "essay";
  position: number;
  points: number;
  options?: Array<{ id: number; option_text: string; is_correct: boolean }>;
}

export function QuizBuilder({ courseId }: { courseId: number }) {
  // Features:
  // - Create quiz with settings
  // - Add questions of different types
  // - Set correct answers
  // - Set points per question
  // - Preview quiz
  // - Passing score configuration
}
```

**API Endpoints to use:**
- `POST /api/admin-courses/:courseId/quizzes` - Create quiz
- `POST /api/admin/quizzes/:quizId/questions` - Add question
- `POST /api/admin/questions/:questionId/options` - Add options

---

### Component 7: EnrollmentManager

```typescript
interface Enrollment {
  user_id: number;
  course_id: number;
  enrollment_status: "active" | "suspended" | "completed" | "dropped";
  payment_status: "free" | "pending" | "completed" | "failed";
  payment_amount: number;
  certificate_earned: boolean;
}

export function EnrollmentManager() {
  // Features:
  // - View pending enrollments
  // - Approve/Reject enrollments
  // - Verify payments
  // - Issue certificates
  // - View enrollment status
  // - Manage enrollment lifecycle
}
```

**API Endpoints to use:**
- `GET /api/admin-enrollments/course/:courseId` - Get enrollments
- `GET /api/admin-enrollments/pending` - Get pending
- `PATCH /api/admin-enrollments/:userId/course/:courseId/approve` - Approve
- `PATCH /api/admin-enrollments/:userId/course/:courseId/verify-payment` - Verify payment
- `POST /api/admin-enrollments/:userId/course/:courseId/certificate` - Issue certificate
- `GET /api/admin-enrollments/ready-for-certificates` - Get ready for certs

---

### Component 8: ProgressTracker

```typescript
interface StudentProgress {
  user_id: number;
  course_id: number;
  progress_percent: number;
  lessons_completed: number;
  total_lessons: number;
  quiz_scores: number[];
  assignment_grades: number[];
}

export function ProgressTracker({ courseId }: { courseId: number }) {
  // Features:
  // - Show all students in course
  // - Display progress bar
  // - Show completion status
  // - Display quiz scores
  // - Display assignment grades
  // - Time spent analytics
  // - Export reports
}
```

**API Endpoints to use:**
- `GET /api/admin-enrollments/course/:courseId` - Get enrollments
- `GET /api/admin-enrollments/user/:userId/course/:courseId` - Get progress details
- `GET /api/admin-enrollments/overdue-assignments` - Get overdue

---

## Color Scheme

```typescript
const colors = {
  primary: "#6bb998",      // Green
  success: "#2e7d32",      // Dark green
  warning: "#f57c00",      // Orange
  danger: "#d32f2f",       // Red
  info: "#1976d2",         // Blue
  light: "#f5f5f5",        // Light gray
  border: "#e0e0e0",       // Border gray
  text: "#333",            // Dark text
  textLight: "#999",       // Light text
  bg: "#fafafa",           // Light background
};
```

---

## Common Styling Patterns

### Header with Title and Button
```typescript
<div style={{
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: "24px",
}}>
  <h2 style={{ margin: 0 }}>Icon Title</h2>
  <button style={{ padding: "10px 20px", ... }}>+ Action</button>
</div>
```

### Message Alert
```typescript
{message && (
  <div style={{
    padding: "12px 16px",
    background: "#e8f5e9",
    color: "#2e7d32",
    borderRadius: "8px",
    marginBottom: "16px",
    fontSize: "14px",
  }}>
    {message}
  </div>
)}
```

### Form Container
```typescript
<div style={{
  background: "#f9f9f9",
  padding: "20px",
  borderRadius: "12px",
  marginBottom: "20px",
  border: "1px solid #e0e0e0",
}}>
  {/* Form fields */}
</div>
```

---

## Integration Checklist

- [ ] Create component file
- [ ] Import useState, useEffect
- [ ] Define TypeScript interfaces
- [ ] Create loadData function
- [ ] Create showMessage function
- [ ] Build UI with consistent styling
- [ ] Add error handling
- [ ] Add loading states
- [ ] Test with real API
- [ ] Export component
- [ ] Add to admin dashboard
- [ ] Test end-to-end

---

## Testing API Endpoints

Use curl to test before implementing UI:

```bash
# Get courses
curl -b cookies.txt http://localhost:4000/api/admin-courses

# Create course
curl -X POST -b cookies.txt -H "Content-Type: application/json" \
  -d '{...}' http://localhost:4000/api/admin-courses

# Get enrollments
curl -b cookies.txt http://localhost:4000/api/admin-enrollments/course/1
```

---

**All backend endpoints are ready to use!**  
**Start with LessonManagement for best results.**
