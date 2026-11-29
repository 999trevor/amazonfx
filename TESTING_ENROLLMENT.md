# 🧪 Testing the Course Enrollment System

## Quick Test Guide

### ✅ Test Scenario 1: New User Enrollment

1. **Go to Courses Page**
   - Navigate to: http://localhost:5173/dashboard
   - You'll see 4 course cards with "ENROLL HERE" buttons

2. **Click "ENROLL HERE" on Beginner Course**
   - Modal opens with "CREATE ACCOUNT" form
   - Header shows: "AMAZON FX ACADEMY"
   - Button says: "ENROLL"

3. **Fill Registration Form**
   ```
   Full Name: John Trader
   Email: john@example.com
   Password: password123
   Confirm Password: password123
   Phone: (optional)
   ✓ Accept Terms
   ```

4. **Click "ENROLL" Button**
   - Account created
   - Automatically enrolled in course
   - Alert: "Registration and enrollment successful! Welcome to Amazon FX Academy!"
   - Modal closes
   - Button changes to "ENROLLED ✓" (grayed out)

5. **Verify in Database**
   ```bash
   cd backend
   node test-enrollment.js
   ```
   - Should show new user
   - Should show enrollment record

---

### ✅ Test Scenario 2: Existing User Login & Enroll

1. **Click "ENROLL HERE" on Another Course**
   - Modal opens

2. **Click "Sign In" Link at Bottom**
   - Form changes to login mode
   - Only shows: Email & Password fields
   - Button says: "ENROLL"
   - Sign-in toggle removed (since you're already registered)

3. **Enter Credentials**
   ```
   Email: john@example.com
   Password: password123
   ```

4. **Click "ENROLL" Button**
   - Logs in with existing account
   - Enrolls in new course
   - Alert: "Login and enrollment successful! Welcome back to Amazon FX Academy!"
   - Button changes to "ENROLLED ✓"

5. **Verify in Database**
   ```bash
   cd backend
   node test-enrollment.js
   ```
   - Should show 2 enrollments for same user

---

### ✅ Test Scenario 3: Already Enrolled User

1. **Refresh Page** (if logged in, token persists)
   - Already enrolled courses show "ENROLLED ✓" button (grayed out)
   - Button is disabled, can't click

2. **Try to Click "ENROLLED ✓" Button**
   - Nothing happens (disabled state)
   - Alert: "You are already enrolled in this course!"

3. **Click "ENROLL HERE" on Unenrolled Course**
   - No modal shown (you're logged in!)
   - Directly enrolls you
   - Alert: "Successfully enrolled in the course!"
   - Button changes to "ENROLLED ✓"

---

## 🎯 Expected Behavior

### Button States:
- **"ENROLL HERE"** (Gold gradient) = Not enrolled, clickable
- **"ENROLLED ✓"** (Gray) = Already enrolled, disabled

### Modal Behavior:
- **Not logged in** = Shows modal with Sign Up/Sign In toggle
- **Logged in** = No modal, direct enrollment
- **Already enrolled** = Alert, no action

### Sign-In Toggle:
- **Shows**: When not logged in (new user needs option to sign in)
- **Hidden**: After successful login/registration

---

## 📊 Database Verification

### Check Enrollments:
```bash
cd backend
node test-enrollment.js
```

### Expected Output:
```
👥 Users:
┌─────────┬────┬──────────────┬────────────────────┐
│ (index) │ id │ name         │ email              │
├─────────┼────┼──────────────┼────────────────────┤
│ 0       │ 4  │ 'John Trader'│ 'john@example.com' │
└─────────┴────┴──────────────┴────────────────────┘

📚 Course Enrollments:
┌─────────┬──────────────┬─────────────────────────────────┬────────────┬─────────────┐
│ (index) │ User         │ Course                          │ Enrolled   │ Completed   │
├─────────┼──────────────┼─────────────────────────────────┼────────────┼─────────────┤
│ 0       │ 'John Trader'│ 'Forex Trading Fundamentals'    │ '10/27...' │ 'In Progress'│
│ 1       │ 'John Trader'│ 'Technical Analysis & Market...'│ '10/27...' │ 'In Progress'│
└─────────┴──────────────┴─────────────────────────────────┴────────────┴─────────────┘
```

---

## 🐛 Common Issues

### Issue: Button still says "ENROLL HERE" after enrollment
**Cause**: State not updating  
**Fix**: Refresh page or check browser console for errors

### Issue: "Already enrolled" error when clicking button
**Cause**: Database already has enrollment  
**Fix**: This is correct behavior! Button should be grayed out.

### Issue: Sign-in toggle still showing after login
**Cause**: isLoggedIn state not set  
**Fix**: Check localStorage for authToken

### Issue: Can't see enrolled courses after refresh
**Cause**: Token expired or not stored  
**Fix**: Login again, check token in localStorage

---

## 🔧 Manual Database Check

```bash
# Access MySQL directly
mysql -u root amazonfx

# Check enrollments
SELECT u.name, c.title, ce.enrolled_at 
FROM course_enrollments ce
JOIN users u ON ce.user_id = u.id
JOIN courses c ON ce.course_id = c.id;

# Exit
exit;
```

---

## ✨ Features Implemented

✅ **"ENROLL HERE"** button text  
✅ **"ENROLL"** button in modal  
✅ Sign-in toggle hidden after enrollment  
✅ Enrollment data stored in `course_enrollments` table  
✅ Button changes to **"ENROLLED ✓"** when enrolled  
✅ Enrolled button is disabled and grayed out  
✅ Direct enrollment for logged-in users  
✅ Enrollment persistence across page refreshes  
✅ Duplicate enrollment prevention  

---

## 🎓 Ready to Test!

1. Open: http://localhost:5173/dashboard
2. Try enrolling in a course
3. Check database with: `node test-enrollment.js`
4. Verify button states change correctly

Happy testing! 🚀
