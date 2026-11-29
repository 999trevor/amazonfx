# 🎯 Admin Dashboard - Quick Start Guide

## Login as Admin

**Step 1:** Navigate to admin login
```
http://localhost:5173/admin-login
```

**Step 2:** Enter credentials
```
Email:    trovenopige@gmail.com
Password: 999_KELLY
```

**Step 3:** You'll be redirected to `/admin`

---

## 📊 Dashboard Overview Tab

What you'll see:
```
┌─────────────────────────────────────────────────┐
│  📊 Dashboard Tab                               │
├─────────────────────────────────────────────────┤
│                                                 │
│  Platform Overview Banner                       │
│  "Monitor platform activity, manage users..."   │
│                                                 │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌──────┐│
│  │  👥     │ │  📚     │ │  ✅     │ │  💰  ││
│  │ Users   │ │ Courses │ │ Enrolls │ │ Rev  ││
│  │  X      │ │  X      │ │  X      │ │ $X   ││
│  └─────────┘ └─────────┘ └─────────┘ └──────┘│
│                                                 │
│  Recent Enrollments    │  Popular Courses      │
│  ─────────────────────────────────────────────│
│  • User enrolled       │  • Course Title       │
│  • User enrolled       │  • Course Title       │
│                                                 │
└─────────────────────────────────────────────────┘
```

**What admins can see:**
- Total users, courses, enrollments, revenue
- Growth metrics ("+12 this month")
- Recent enrollment activity with user names
- Most popular courses
- All in REAL-TIME from the database!

---

## 👥 Users Management Tab

What you'll see:
```
┌──────────────────────────────────────────────────────────────────┐
│  User Management                                                 │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  USER         EMAIL              ROLE    STATUS   ACTIONS       │
│  ─────────────────────────────────────────────────────────────  │
│  👤 John      john@email.com    MEMBER  ACTIVE   [Role▼]       │
│                                                   [Status▼]      │
│                                                   [View]         │
│                                                   [Delete]       │
│                                                                  │
│  👤 Jane      jane@email.com    ADMIN   ACTIVE   [Role▼]       │
│                                                   [Status▼]      │
│                                                   [View]         │
│                                                   [Delete]       │
└──────────────────────────────────────────────────────────────────┘
```

**What admins can do:**

### 1. Change User Role
- Click role dropdown
- Select "Admin" or "Member"
- See success message: "✅ Role updated to admin"

### 2. Change User Status
- Click status dropdown
- Select: Active, Suspended, or Inactive
- See success message: "✅ Status updated to suspended"

### 3. View User Details (Click "View" button)
```
┌─────────────────────────────────────────────┐
│  User Details                          [×]  │
├─────────────────────────────────────────────┤
│                                             │
│  👤  John Doe                               │
│      john@email.com                         │
│      [MEMBER] [ACTIVE]                      │
│                                             │
│      5           Jan 2024      3 days ago   │
│   Enrollments   Joined        Last Login   │
│                                             │
│  [Suspend User]  [Delete User]  [Close]    │
│                                             │
└─────────────────────────────────────────────┘
```

Shows:
- User avatar and name
- Email address
- Current role and status
- Number of enrollments
- Join date
- Last login date
- Quick action buttons

### 4. Delete User (Permanent!)
- Click "Delete" button (red)
- Confirm: "⚠️ Are you sure you want to delete John? This action cannot be undone."
- Click OK
- User removed from database
- See message: "✅ User John deleted"

---

## 📚 Courses Tab

What you'll see:
```
┌────────────────────────────────────────────────┐
│  Forex Fundamentals                            │
│  [BEGINNER] [FREE] 24 students                 │
│                         [View Details →]       │
├────────────────────────────────────────────────┤
│  Advanced Trading Strategies                   │
│  [ADVANCED] [$99.99] 12 students              │
│                         [View Details →]       │
└────────────────────────────────────────────────┘
```

**What admins can see:**
- All courses in the platform
- Course level (Beginner, Intermediate, Advanced)
- Pricing (Free or paid)
- Student enrollment count
- Can search courses by title

---

## 💰 Billing Tab

What you'll see:
```
┌─────────────────────────────────────────────┐
│  Payment Overview                           │
├─────────────────────────────────────────────┤
│                                             │
│       45                28             3    │
│   Confirmed          Pending        Failed  │
│   $12,450           $2,100                  │
│                                             │
└─────────────────────────────────────────────┘
```

**What admins can see:**
- Total confirmed payments and revenue
- Pending payments requiring approval
- Failed payments needing review
- All payment statistics

---

## 💬 Community Tab

What you'll see:
```
┌─────────────────────────────────────────────┐
│  Community Moderation                       │
├─────────────────────────────────────────────┤
│                                             │
│     127                    3                │
│  Total Posts          ⚠️ Reported Posts    │
│                                             │
│  [ Community features coming soon ]         │
│                                             │
└─────────────────────────────────────────────┘
```

**What admins can see:**
- Total community posts
- Number of reported posts (needs moderation)
- Placeholder for future features

---

## 🔔 Toast Notifications

When you take actions, you'll see notifications:

**Success (Green):**
```
┌──────────────────────────────┐
│ ✅ Role updated to admin     │
└──────────────────────────────┘
```

**Error (Red):**
```
┌──────────────────────────────┐
│ ❌ Failed to update role     │
└──────────────────────────────┘
```

Appears in top-right corner, disappears after 3 seconds.

---

## 🎯 Common Admin Tasks

### Task 1: Make a user an admin
1. Go to **Users** tab
2. Find the user (or search by name/email)
3. Click role dropdown
4. Select **"Admin"**
5. ✅ Done! User is now admin

### Task 2: Suspend a troublesome user
1. Go to **Users** tab
2. Click **"View"** on the user
3. Click **"Suspend User"** button
4. ✅ User account is suspended (can't login)

### Task 3: Delete a spam account
1. Go to **Users** tab
2. Click **"Delete"** button (or "View" → "Delete User")
3. Confirm deletion warning
4. ✅ User permanently deleted

### Task 4: Check platform revenue
1. Go to **Billing** tab
2. See confirmed payments and total revenue
3. Check pending and failed payments

### Task 5: Monitor user activity
1. Go to **Dashboard** tab
2. Scroll to "Recent Enrollments"
3. See who enrolled in what courses
4. Check "Popular Courses" section

---

## 🚨 Important Notes

**⚠️ Destructive Actions:**
- Deleting users is **PERMANENT** - cannot be undone
- Suspending users blocks their login immediately
- Changing roles gives/removes admin access instantly

**🔒 Security:**
- Only users with `role = "admin"` in database can access `/admin`
- Non-admin users are redirected to regular dashboard
- All actions are logged to backend console

**🎨 Design:**
- Same green theme as user dashboard
- Familiar navigation and layout
- Professional, clean interface

---

## 💡 Pro Tips

1. **Search is your friend:** Use the search box to quickly find users by name or email

2. **Watch the counters:** Sidebar shows live counts (number of users, pending payments, etc.)

3. **Check Dashboard first:** Overview tab gives you quick platform health at a glance

4. **Use View before Delete:** Always view user details before deleting to confirm it's the right person

5. **Toast notifications tell you everything:** Watch top-right for success/error messages

6. **Switch views easily:** Click "Switch to User View" in sidebar to see the platform as a regular user

---

**You're now ready to manage the AmazonFX platform!** 🎉
