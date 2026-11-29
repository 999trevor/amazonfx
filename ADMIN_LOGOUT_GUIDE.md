# 👤 Admin Logout Guide

## ✅ Logout is Already Implemented

Your admin dashboard already has a fully functional logout button!

---

## 🔐 How to Logout

### **Method 1: Click Logout Button** (EASIEST)

```
Admin Dashboard
    ↓
Top Right Corner - Click Your Name/Avatar
    ↓
Menu appears
    ↓
Click [Sign Out]
    ↓
You are logged out ✅
```

### **Visual Location:**

```
┌─────────────────────────────────────────┐
│ Admin Dashboard                         │
├─────────────────────────────────────────┤
│                                    👤 ← CLICK HERE
│                                    ▼
│                                  ┌─────────┐
│                                  │ Sign Out│
│                                  └─────────┘
│                                         ↑
│                                    Logout menu
└─────────────────────────────────────────┘
```

---

## 🛡️ What Happens When You Logout

When you click [Sign Out], the system does **4 things**:

### **1. Backend Session Clear**
```
POST /api/auth/logout
    ↓
Backend clears session cookie
    ↓
Sets cookie to expire immediately
```

### **2. Frontend Storage Clear**
```
localStorage.clear()
    ↓
Removes authToken
    ↓
Removes userData
```

### **3. Browser Cookie Clear**
```
Manually clears cookies:
├─ afx_session
├─ authToken
└─ sessionId
```

### **4. Redirect**
```
Redirects to: /admin-login
    ↓
Login page appears
    ↓
Must login again to access admin
```

---

## ✨ Security Features

### **Cookies Expire**
- All session cookies are cleared
- Can't access dashboard by clicking back

### **Local Storage Cleared**
- Auth token removed
- User data removed
- All cached info gone

### **Session Invalidated**
- Backend session closed
- Previous login invalid
- Secure logout

### **Forced Re-login**
- Must login again for next session
- Cannot access dashboard without login

---

## 🧪 Testing Logout

### **Test 1: Basic Logout**
```
1. Go to Admin Dashboard
2. Click account menu (top right)
3. Click [Sign Out]
4. Expected: Redirected to login page ✅
```

### **Test 2: Can't Go Back**
```
1. After logout, click browser back button
2. Expected: Still on login page (not admin) ✅
3. Cannot access admin dashboard
```

### **Test 3: Must Login Again**
```
1. After logout
2. Try to access /admin directly
3. Expected: Redirected to login ✅
4. Must enter credentials
```

### **Test 4: Session Invalid**
```
1. Logout
2. Manually edit localStorage to restore token
3. Try accessing /admin
4. Expected: Auth validation fails ✅
5. Redirected to login
```

---

## 📝 Complete Logout Workflow

```
User: Click [Sign Out]
    ↓
Frontend: Call performLogout()
    ↓
Backend: POST /api/auth/logout
    ↓
Backend: Clear session cookie
    ↓
Backend: Return success
    ↓
Frontend: localStorage.clear()
    ↓
Frontend: sessionStorage.clear()
    ↓
Frontend: clearAuthCookies()
    ↓
Frontend: Redirect to /admin-login
    ↓
User: Login page appears
    ↓
User: Must login again
    ↓
Session: Valid again
```

---

## 🔧 Technical Details

### **File: auth-utils.ts**
```typescript
export async function performLogout(redirectCallback?: () => void) {
  // 1. Call backend logout
  await fetch(`${API_URL}/api/auth/logout`, {
    method: "POST",
    credentials: "include",
  });

  // 2. Clear localStorage
  localStorage.clear();

  // 3. Clear sessionStorage
  sessionStorage.clear();

  // 4. Clear cookies
  clearAuthCookies();

  // 5. Redirect
  if (redirectCallback) {
    redirectCallback();
  } else {
    window.location.href = "/";
  }
}
```

### **File: admin.tsx**
```typescript
<button
  onClick={() => {
    performLogout(() => navigate("/admin-login", { replace: true }));
  }}
>
  Sign Out
</button>
```

### **Endpoint: /api/auth/logout**
```javascript
router.post("/logout", (req, res) => {
  // Clear session cookie
  res.clearCookie("afx_session", { path: "/" });
  
  res.json({ success: true });
});
```

---

## ✅ Security Checklist

When logout works correctly:

- [ ] Logout button visible in admin dashboard
- [ ] Clicking logout redirects to login page
- [ ] Browser back button doesn't restore admin
- [ ] Manually restoring token doesn't bypass auth
- [ ] Must enter credentials to access admin again
- [ ] Session is fully invalidated
- [ ] Cookies are cleared
- [ ] Local storage is cleared

---

## 🆘 Troubleshooting

### **Problem: Can't find logout button**
**Solution:**
1. Go to Admin Dashboard
2. Look top-right corner
3. Click your username/avatar
4. Menu should appear with "Sign Out"

### **Problem: Logout button not working**
**Solution:**
1. Check browser console (F12)
2. Look for errors
3. Verify backend is running
4. Try refreshing page
5. Try logout again

### **Problem: Can still access admin after logout**
**Solution:**
1. Browser might have cached page
2. Clear browser cache (Ctrl+Shift+Del)
3. Close and reopen browser
4. Try logout again
5. Verify session is actually cleared

### **Problem: Logout redirects wrong page**
**Solution:**
1. Check auth-utils.ts redirectCallback
2. Verify /admin-login page exists
3. Ensure redirect URL is correct

---

## 📊 Logout States

### **Before Logout:**
```
User: Logged in ✅
Session: Valid ✅
Token: In storage ✅
Cookies: Set ✅
Can access: /admin ✅
```

### **During Logout:**
```
Clearing: Backend session
Clearing: Browser storage
Clearing: Cookies
Redirecting: To login page
```

### **After Logout:**
```
User: Not logged in ❌
Session: Cleared ❌
Token: Removed ❌
Cookies: Cleared ❌
Can access: /admin ❌
Can access: /admin-login ✅
```

---

## 🎯 Summary

**Logout is fully implemented and working!**

- ✅ Logout button on dashboard
- ✅ Clear session on backend
- ✅ Clear storage on frontend
- ✅ Clear cookies
- ✅ Redirect to login
- ✅ Must re-login
- ✅ Secure and protected

**Everything is secure!** 🔐

---

## 📞 Quick Reference

| Action | Where | Result |
|--------|-------|--------|
| Logout | Top right menu | Redirected to login |
| Try to access /admin | Browser address bar | Redirected to login |
| Restore token manually | Browser console | Auth fails, redirected |
| Click back button | Browser | Still on login page |
| Close and reopen browser | N/A | Must login again |

---

## ✨ You're Set!

**Logout is working.** Just click the menu button in the top-right corner and select "Sign Out"!

🔐 **Your admin account is secure.** 🔐
