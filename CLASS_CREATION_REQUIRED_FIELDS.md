# Class Creation - Required Fields Guide

**Error Message:** "Provide a title, description, date, duration, and status."

This means one or more required fields are missing or invalid.

---

## ✅ REQUIRED FIELDS (ALL MUST BE FILLED)

### 1. **TITLE** ⭐ (Required)
- **Field Name:** Title
- **Type:** Text input
- **Min Length:** 3 characters
- **Max Length:** 160 characters
- **Examples:**
  - ✅ "Forex Trading Basics"
  - ✅ "Advanced Position Sizing"
  - ✅ "Live Trading Session"
- **❌ Invalid:**
  - "Fx" (too short, needs min 3 chars)
  - (empty)

**How to fill:**
```
Click in Title field
Type class name: "Forex Trading Basics"
```

---

### 2. **DESCRIPTION** ⭐ (Required)
- **Field Name:** Description
- **Type:** Text area (multi-line)
- **Min Length:** 10 characters
- **Max Length:** 5000 characters
- **Examples:**
  - ✅ "Learn the fundamentals of forex trading including currency pairs, pips, spreads, and basic strategies for beginners."
  - ✅ "In this class, we'll cover advanced techniques for position sizing, risk management, and portfolio allocation strategies."
  - ✅ "Join us for a live trading session where we'll apply technical analysis and discuss real-time trading opportunities."
- **❌ Invalid:**
  - "Learn forex" (too short, needs min 10 chars)
  - (empty)

**How to fill:**
```
Click in Description field
Type detailed description (at least 10 characters)
Example: "Learn fundamental forex trading concepts and strategies"
```

---

### 3. **DATE & TIME** ⭐ (Required)
- **Field Name:** Start Date & Time
- **Type:** Date/Time picker
- **Format:** Must select FUTURE date (not past)
- **Examples:**
  - ✅ "Oct 30, 2026 at 2:30 PM"
  - ✅ "Nov 5, 2026 at 10:00 AM"
  - ✅ "Today + 2 hours from now"
- **❌ Invalid:**
  - Past dates (Oct 25, 2026)
  - (empty)

**How to fill:**
```
Click on Start Date & Time field
Calendar picker opens
1. Select a FUTURE date (after today)
2. Select time (hours and minutes)
3. Click OK/Confirm
```

---

### 4. **DURATION** ⭐ (Required)
- **Field Name:** Duration (minutes)
- **Type:** Number input
- **Min Value:** 1 minute
- **Max Value:** 1440 minutes (24 hours)
- **Examples:**
  - ✅ 60 (1 hour)
  - ✅ 90 (1.5 hours)
  - ✅ 120 (2 hours)
  - ✅ 180 (3 hours)
- **❌ Invalid:**
  - 0 (too low)
  - 1500 (too high, max 1440)
  - (empty)

**How to fill:**
```
Click in Duration field
Enter number of minutes: 120
(This means 2 hours)
```

---

### 5. **STATUS** ⭐ (Optional but auto-set)
- **Field Name:** Status
- **Type:** Auto-set to "scheduled"
- **Possible Values:**
  - scheduled (default) ← Selected automatically
  - in_progress (during class)
  - completed (after class)
  - cancelled (if cancelled)
- **Note:** Status is automatically set to "scheduled" when creating. You don't need to fill this.

---

## OPTIONAL FIELDS (Can leave empty or use defaults)

### 6. Max Capacity (Optional)
- **Default:** 50 students
- **Min:** 1
- **Max:** 500
- **Can adjust** or leave at default

### 7. Difficulty Level (Optional)
- **Default:** "Beginner"
- **Options:**
  - Beginner (easiest)
  - Intermediate
  - Advanced
  - Professional (hardest)
- **Can choose** or leave at default

### 8. Instructor (Optional)
- **Default:** Not assigned
- **Can assign** from list of instructors
- **Can leave empty**

---

## 🎯 QUICK CHECKLIST

Before clicking "Create Class":

```
☐ TITLE
  - Not empty
  - At least 3 characters
  - Example: "Forex Trading Basics"

☐ DESCRIPTION
  - Not empty
  - At least 10 characters
  - At least one full sentence
  - Example: "Learn fundamental forex trading concepts, terminology, and basic strategies for beginners starting their trading journey."

☐ START DATE & TIME
  - Selected from calendar
  - MUST be in the future (not past date)
  - Example: Oct 30, 2026 at 2:30 PM

☐ DURATION
  - Number filled in
  - Between 1-1440 minutes
  - Example: 120 (means 2 hours)

☐ MAX CAPACITY (optional)
  - Number between 1-500
  - Or leave as default (50)

☐ DIFFICULTY (optional)
  - Choose from dropdown
  - Or leave as default (Beginner)

READY TO CREATE ✅
```

---

## 📝 COMPLETE EXAMPLE

Here's a complete, valid example:

```
TITLE:
"Forex Trading Basics"

DESCRIPTION:
"Learn the fundamentals of forex trading, including currency pairs, pips, spreads, and basic strategies. This beginner-friendly class covers market hours, how to read quotes, and introduces common trading terms."

START DATE & TIME:
October 30, 2026 at 2:30 PM
(Use calendar picker to select)

DURATION:
120
(This means 2 hours)

MAX CAPACITY:
50
(Default is fine)

DIFFICULTY:
Beginner
(Default is fine)

[Click "Create Class"] ✅
```

---

## 🚨 ERROR CAUSES & FIXES

### Error: "Provide a title"
**Cause:** Title field is empty or too short (< 3 chars)
**Fix:** 
1. Click Title field
2. Type at least 3 characters
3. Example: "Forex 101"

---

### Error: "Provide a description"
**Cause:** Description is empty or too short (< 10 chars)
**Fix:**
1. Click Description field
2. Type at least 10 characters
3. Example: "Learn forex trading basics and strategies"

---

### Error: "Provide a date"
**Cause:** Date/Time not selected
**Fix:**
1. Click "Start Date & Time" field
2. Calendar/time picker opens
3. Select a date (must be FUTURE, not past)
4. Select a time
5. Confirm

---

### Error: "Provide a duration"
**Cause:** Duration field is empty or invalid
**Fix:**
1. Click Duration field
2. Enter a number between 1-1440
3. Example: "120" for 2 hours
4. Don't enter text, only numbers

---

### Error: "Provide a status"
**Cause:** This auto-sets to "scheduled", shouldn't need to fill
**Fix:**
1. Refresh page
2. Try creating class again
3. Status will be auto-set

---

## 📋 STEP-BY-STEP FORM COMPLETION

### Step 1: Title
```
🔘 Click Title field (dark input box with gold label)
⌨️ Type: "Forex Trading Basics"
✅ Check: Shows text without error
```

### Step 2: Description
```
🔘 Click Description field (larger text area with gold label)
⌨️ Type: "Learn the fundamentals of forex trading, including currency pairs, pips, spreads, and basic strategies for beginners."
✅ Check: Shows text without error
```

### Step 3: Start Date & Time
```
🔘 Click "Start Date & Time" field
📅 Calendar picker appears
  ├─ Click future date (e.g., Oct 30)
  ├─ Set time (e.g., 2:30 PM)
  └─ Confirm/OK
✅ Check: Shows "Oct 30, 2026 2:30 PM" or similar
```

### Step 4: Duration
```
🔘 Click Duration field
⌨️ Type: 120
(This is 2 hours)
✅ Check: Shows "120"
```

### Step 5: Max Capacity (Optional)
```
🔘 Click Max Capacity field
⌨️ Type: 50 (or leave default)
✅ Check: Shows "50"
```

### Step 6: Difficulty (Optional)
```
🔘 Click Difficulty dropdown
📋 Select: "Beginner" (or other level)
✅ Check: Shows selected difficulty
```

### Step 7: Create
```
🔘 Click [Create Class] button
⏳ Wait for response
✅ Should see: "Class created successfully!"
✅ Class appears in list below
```

---

## ✅ VALIDATION RULES

| Field | Min | Max | Required | Type |
|-------|-----|-----|----------|------|
| Title | 3 chars | 160 chars | ✅ Yes | Text |
| Description | 10 chars | 5000 chars | ✅ Yes | Text |
| Date/Time | Future | - | ✅ Yes | DateTime |
| Duration | 1 min | 1440 min | ✅ Yes | Number |
| Capacity | 1 | 500 | ❌ No | Number |
| Difficulty | - | - | ❌ No | Select |
| Instructor | - | - | ❌ No | Select |
| Status | scheduled | - | (Auto) | - |

---

## 🎓 REAL EXAMPLES TO COPY

### Example 1: Beginner Class
```
Title: Forex Trading Basics
Description: This beginner-friendly class introduces the fundamentals of forex trading. Learn about currency pairs, how to read quotes, understand pips and spreads, and discover basic trading strategies.
Date/Time: Oct 30, 2026 at 2:00 PM
Duration: 90 minutes
Difficulty: Beginner
```

### Example 2: Intermediate Class
```
Title: Technical Analysis Mastery
Description: Build on your forex knowledge with advanced technical analysis techniques. This class covers chart patterns, support and resistance levels, moving averages, MACD, RSI indicators, and how to combine them for trading signals.
Date/Time: Nov 5, 2026 at 3:30 PM
Duration: 120 minutes
Difficulty: Intermediate
```

### Example 3: Advanced Class
```
Title: Risk Management & Position Sizing
Description: Learn professional risk management strategies used by institutional traders. Discover position sizing calculations, portfolio management, drawdown control, and how to implement stop losses effectively to protect your capital.
Date/Time: Nov 12, 2026 at 10:00 AM
Duration: 150 minutes
Difficulty: Advanced
```

### Example 4: Live Trading Session
```
Title: Live Trading Session - Real Market Analysis
Description: Join us for a live trading session where we analyze current market conditions, identify trading opportunities, and discuss strategies in real-time. Bring your questions and watch professional trading in action.
Date/Time: Nov 8, 2026 at 4:00 PM
Duration: 120 minutes
Difficulty: Intermediate
```

---

## 💡 TIPS

✅ **DO:**
- Fill all required fields before clicking Create
- Use descriptive titles that tell what the class is about
- Write clear, detailed descriptions
- Pick future dates (not past)
- Use realistic durations (60-180 minutes typical)
- Review all fields before creating

❌ **DON'T:**
- Leave required fields empty
- Use titles shorter than 3 characters
- Use descriptions shorter than 10 characters
- Pick past dates
- Enter 0 or negative duration
- Forget to click "Create Class" button

---

## 🆘 STILL HAVING ISSUES?

If you're still getting the error:

1. **Refresh the page:** F5
2. **Log out and log back in:** Clears any token issues
3. **Check browser console:** F12 → Console for detailed errors
4. **Try different browser:** If stuck on one browser
5. **Check all fields are filled:** Go through checklist again

---

## ✅ SUCCESS INDICATORS

You know it worked when:

1. ✅ Form disappears
2. ✅ See message: "Class created successfully!"
3. ✅ New class appears in list below
4. ✅ Can click on class to edit or manage

---

**Ready? Go create your first class!** 🚀

Fill in all required fields, click Create, and you're done! ✨
