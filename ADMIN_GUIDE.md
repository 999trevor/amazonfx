# 👑 Admin Panel Guide - Amazon FX Academy

## ✅ Admin User Created!

**Your Admin Account**:
- 📧 **Email**: trovenopige@gmail.com
- 👤 **Username**: amazon
- 🔑 **Role**: admin

---

## 🎯 How to Access Admin Panel

1. Go to http://localhost:5173/dashboard
2. Login with: **trovenopige@gmail.com**
3. Look at the sidebar - you'll see a new **"Admin"** menu item
4. Click **"Admin"** to open the admin panel

---

## 🛠️ Admin Panel Features

### 📊 Dashboard Overview
Shows at the top:
- **Registered members** - Total user count
- **Courses** - Total courses in system
- **Upcoming classes** - Scheduled classes count

---

### 👥 Members Tab

**What You Can Do**:
- ✅ View all registered members
- ✅ See member names and emails
- ✅ See when they joined
- ✅ **Change member roles** (Member ↔ Admin)
- ✅ Promote users to admin
- ✅ Demote admins to members

**How to Change Role**:
1. Go to **Members** tab
2. Find the user
3. Use the dropdown to select "Member" or "Admin"
4. Changes are instant

---

### 📚 Courses Tab

**What You Can Do**:
- ✅ **Create new courses**
- ✅ Edit course status (Draft, Published, Archived)
- ✅ Delete courses
- ✅ Manage course details

**How to Create a Course**:
1. Go to **Courses** tab
2. Fill in the form:
   - **Title**: Course name
   - **Level**: Beginner, Intermediate, or Advanced
   - **Estimated minutes**: How long the course takes
   - **Publish status**: Draft or Published
   - **Description**: Course details
3. Click **"Create course"**

**Course Status Options**:
- **Draft** - Course not visible to students
- **Published** - Course visible in catalog
- **Archived** - Course hidden but data preserved

**Current Courses** (as of now):
1. 🌱 Beginner - Forex Trading Fundamentals (FREE)
2. 📊 Intermediate - Technical Analysis ($100)
3. 🚀 Advanced - Professional Trading ($200)
4. 💎 Professional - Institutional Trading ($300)

---

### 📅 Classes Tab

**What You Can Do**:
- ✅ **Schedule new classes**
- ✅ Edit class status (Scheduled, Cancelled, Completed)
- ✅ Delete classes
- ✅ Manage live trading sessions

**How to Schedule a Class**:
1. Go to **Classes** tab
2. Fill in the form:
   - **Title**: Class name
   - **Start date and time**: When it starts
   - **Duration in minutes**: How long (default 60)
   - **Description**: Class details
3. Click **"Schedule class"**

**Class Status Options**:
- **Scheduled** - Class is upcoming
- **Cancelled** - Class was cancelled
- **Completed** - Class already happened

---

## 🔐 Admin Permissions

### What Admins Can Do:
✅ View all members
✅ Promote/demote users
✅ Create courses
✅ Edit course status
✅ Delete courses
✅ Schedule classes
✅ Cancel classes
✅ Delete classes
✅ Access admin-only API endpoints

### What Members Cannot Do:
❌ See Admin menu item
❌ Access admin panel
❌ Create courses
❌ Manage users
❌ Schedule classes

---

## 📋 Admin Workflow Examples

### Example 1: Create a New Course
```
1. Login as admin
2. Click "Admin" in sidebar
3. Go to "Courses" tab
4. Fill in:
   - Title: "Risk Management Mastery"
   - Level: Intermediate
   - Minutes: 120
   - Status: Published
   - Description: "Learn to protect your capital..."
5. Click "Create course"
6. Course appears in the catalog!
```

### Example 2: Promote a User to Admin
```
1. Login as admin
2. Click "Admin" in sidebar
3. Go to "Members" tab
4. Find user: "markopige"
5. Change dropdown from "Member" to "Admin"
6. User now has admin access!
```

### Example 3: Schedule a Live Class
```
1. Login as admin
2. Click "Admin" in sidebar
3. Go to "Classes" tab
4. Fill in:
   - Title: "Live Market Analysis Session"
   - Start: Tomorrow 10:00 AM
   - Duration: 90 minutes
   - Description: "Live analysis of EUR/USD..."
5. Click "Schedule class"
6. Class appears in dashboard!
```

---

## 🎨 Admin Panel Features

### Visual Design
- Clean dark theme with gold accents
- Stats cards at the top
- Tab navigation (Members, Courses, Classes)
- Forms for creating content
- Tables for viewing data
- Dropdown selectors for status changes
- Delete buttons (with confirmation)

### User Experience
- **Instant updates** - Changes apply immediately
- **Success messages** - "Course created", "Role updated"
- **Error handling** - Clear error messages
- **Confirmation dialogs** - Before deleting
- **Form validation** - Required fields checked
- **Loading states** - Buttons disabled while processing

---

## 🗄️ Database Access

As admin, your actions modify these tables:
- **users** - Member management
- **courses** - Course catalog
- **classes** - Live class schedule
- **course_enrollments** - Student enrollments (read-only)
- **posts** - Community posts (read-only)

---

## 🔌 Admin API Endpoints

### Overview
- `GET /api/admin/overview` - Dashboard stats

### Members
- `GET /api/admin/users` - List all users
- `PATCH /api/admin/users/:id/role` - Change user role

### Courses
- `GET /api/admin/courses` - List all courses
- `POST /api/admin/courses` - Create course
- `PATCH /api/admin/courses/:id` - Update course
- `DELETE /api/admin/courses/:id` - Delete course

### Classes
- `GET /api/admin/classes` - List all classes
- `POST /api/admin/classes` - Schedule class
- `PATCH /api/admin/classes/:id` - Update class
- `DELETE /api/admin/classes/:id` - Delete class

---

## 🚨 Important Notes

### Security
- ⚠️ Only admins can access admin endpoints
- ⚠️ API validates admin role on every request
- ⚠️ Non-admins get 403 Forbidden errors

### Best Practices
- ✅ Always use "Draft" status when testing
- ✅ Confirm before deleting courses (enrollments are lost!)
- ✅ Keep member roles accurate
- ✅ Schedule classes at reasonable times
- ✅ Write clear course descriptions

### Data Safety
- 🔒 Deleting a course also deletes enrollments
- 🔒 Deleting a class is permanent
- 🔒 Role changes are immediate
- 🔒 Published courses are visible to all users

---

## 📊 Current System Status

### Users
- **Total**: 3 users
- **Admins**: 1 (amazon)
- **Members**: 2

### Courses
- **Total**: 4 courses
- **Published**: 4
- **Price range**: FREE - $300

### Classes
- **Total**: Check admin panel
- **Scheduled**: Check admin panel

---

## 🎓 Quick Start for Admins

### First Time Setup
1. ✅ Login with admin account
2. ✅ Click "Admin" in sidebar
3. ✅ Review existing courses
4. ✅ Check member list
5. ✅ Review scheduled classes

### Daily Tasks
- Check new member registrations
- Review course enrollments
- Monitor community posts (if needed)
- Schedule new classes
- Update course statuses

### Content Management
- Create seasonal courses
- Archive outdated content
- Promote active members to instructors
- Schedule weekly trading sessions

---

## 🌐 Access Now

**Admin Login**:
1. Go to: http://localhost:5173/dashboard
2. Email: **trovenopige@gmail.com**
3. Click **"Admin"** in the sidebar
4. Start managing your academy!

---

## 🎉 You're All Set!

Your admin panel is ready with full control over:
- 👥 User management
- 📚 Course creation
- 📅 Class scheduling
- 📊 Platform statistics

**Happy managing!** 👑✨
