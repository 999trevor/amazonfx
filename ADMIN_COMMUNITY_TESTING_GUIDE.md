# Admin Community Management - Testing Guide

## 🎯 Quick Start

### Access the Feature
1. Open http://localhost:5173 (frontend running)
2. Log in as admin user
3. Navigate to Admin section
4. Click the **"Community Feed"** tab (NEW!)

### Expected UI Components

```
Admin Dashboard Tabs:
┌─────────┬─────────┬─────────┬──────────────────┐
│ Members │ Courses │ Classes │ Community Feed ✨ │
└─────────┴─────────┴─────────┴──────────────────┘

Community Management:
┌──────────────────────────────────────┐
│ 📊 Tabs:                             │
│  • Posts (with status filters)       │
│  • Reported Posts                    │
│  • Banned Users                      │
└──────────────────────────────────────┘
```

## ✅ Verification Checklist

### UI Integration
- [ ] "Community Feed" tab visible in admin dashboard
- [ ] Tab click loads CommunityManagement component
- [ ] No console errors on tab load
- [ ] Tab styling matches other admin tabs

### Posts Management Tab
- [ ] Displays list of community posts
- [ ] Shows post author, date, content preview
- [ ] Status filter dropdown works (All, Pending, Approved, Rejected, Reported)
- [ ] Pinned posts appear at top
- [ ] Post count matches total in database

### Post Actions (Per Post)
- [ ] **Approve** button appears for pending posts
  - Click → fills moderation form
  - Enter notes (optional)
  - Submit → post marked approved
  - Verify `moderation_status = 'approved'` in DB

- [ ] **Reject** button appears
  - Click → rejection reason modal
  - Enter reason (required)
  - Submit → post marked rejected
  - Verify post hidden from users
  - Original content preserved in DB

- [ ] **Pin** button appears
  - Click → post moves to top
  - Button changes to "Unpin"
  - Verify `is_pinned = true` and `pinned_at` timestamp in DB

- [ ] **Unpin** button works
  - Removes pinned status
  - Post returns to chronological order
  - Verify `is_pinned = false` in DB

- [ ] **Edit** button opens edit modal
  - Modify post content
  - Submit → content updated
  - Original content saved in `original_content` column
  - Edit timestamp recorded
  - User cannot edit own post anymore (immutable)

- [ ] **Delete** button removes post
  - Confirmation dialog appears
  - Click confirm → post deleted
  - Post vanishes from users' feed
  - Entry logged in moderation_log

### Reported Posts Tab
- [ ] Shows posts with reports
- [ ] Report count displayed
- [ ] Click report → shows details
- [ ] Can perform same actions as Posts tab

### Banned Users Tab
- [ ] Lists all currently banned users
- [ ] Shows ban reason
- [ ] Shows ban expiration (or "Permanent")
- [ ] Shows admin who issued ban
- [ ] **Unban** button removes ban early
  - Verify `expires_at` timestamp updated or removed

### Security Tests

#### Test 1: Non-Admin User Access
```
Steps:
1. Open admin panel as regular user
2. Verify Community Feed tab NOT visible (or 403 if clicked)
3. Direct URL access: http://localhost:5173/admin#community
   → Should not load community component
```

#### Test 2: Non-Authenticated Access
```
Steps:
1. Open new incognito window
2. Try accessing API directly:
   curl http://localhost:4000/api/admin/community/posts
   → Should get 401 Unauthorized
3. With invalid token:
   curl -H "Authorization: Bearer invalid" \
     http://localhost:4000/api/admin/community/posts
   → Should get 401 Unauthorized
```

#### Test 3: Non-Admin API Access
```
Steps:
1. Get user (non-admin) token
2. Try API with user token:
   curl -H "Authorization: Bearer USER_TOKEN" \
     http://localhost:4000/api/admin/community/posts
   → Should get 403 Forbidden
3. Try other admin endpoints with user token:
   - DELETE /api/admin/community/posts/1 → 403
   - PUT /api/admin/community/posts/1/approve → 403
   - POST /api/admin/community/ban-user → 403
```

## 📊 Database Verification

### Check Migration Applied
```sql
-- Verify migration 015 applied
SELECT * FROM information_schema.TABLES 
WHERE TABLE_SCHEMA = 'fx_platform' 
AND TABLE_NAME IN ('user_post_bans', 'post_moderation_log');

-- Should show 2 tables
```

### Check Posts Table Updates
```sql
-- Verify new posts columns
SELECT COLUMN_NAME FROM information_schema.COLUMNS
WHERE TABLE_NAME = 'posts'
AND COLUMN_NAME IN (
  'is_approved', 'is_pinned', 'pinned_by', 'pinned_at',
  'edited_by', 'edited_at', 'original_content',
  'moderation_status', 'moderation_notes'
);

-- Should show all 9 columns
```

### Check Moderation Log
```sql
-- View moderation actions
SELECT * FROM post_moderation_log ORDER BY created_at DESC;

-- Should show entries for:
-- - approve, reject, delete, pin, unpin, edit, ban
```

### Check User Bans
```sql
-- View active bans
SELECT u.name, upb.reason, upb.expires_at
FROM user_post_bans upb
JOIN users u ON upb.user_id = u.id
WHERE upb.expires_at > NOW() OR upb.expires_at IS NULL;
```

## 🧪 Workflow Tests

### Complete Moderation Workflow
1. **Setup:** Post created by user → moderation_status = 'pending'
2. **Review:** Admin views pending posts via status filter
3. **Decision:**
   - Approve → mark as 'approved' → visible to all
   - Reject → mark as 'rejected' → hidden from users
4. **Actions:**
   - Pin approved posts → appears at top
   - Edit if needed → original preserved
   - Delete violators → logged in audit trail
5. **Escalation:**
   - Repeated violations → Ban user
   - Set duration → temporary or permanent
   - User cannot post → 403 Forbidden on create

### User Ban Workflow
1. **Trigger:** Admin clicks "Ban Author" on post
2. **Modal:** Ban duration selector (1-365 days)
3. **Applied:** `user_post_bans` record created
4. **Enforcement:** User cannot POST /api/community/posts
5. **Expiration:** Automatic after duration
6. **Manual:** Admin can unban early

## 🐛 Troubleshooting

| Issue | Solution |
|-------|----------|
| Community Feed tab not visible | Ensure logged in as admin (role='admin' in users table) |
| Posts not loading | Check network tab for 401/403 errors, verify admin token valid |
| Approve/Reject buttons hidden | Ensure posts have `moderation_status` column |
| Ban not working | Verify `user_post_bans` table exists, check unique constraint |
| Edit shows old content | Check `original_content` column in posts table |
| Moderation log empty | Verify `post_moderation_log` table exists, check admin ID |

## 📱 Browser Testing Steps

### Step 1: Navigate to Admin Dashboard
```
URL: http://localhost:5173/admin
Expected: See 4 tabs: Members, Courses, Classes, Community Feed
```

### Step 2: Click Community Feed Tab
```
Expected: 
- Component loads with loading spinner (briefly)
- Shows "Posts" tab with post list
- Shows filter dropdown: "All", "Pending", "Approved", "Rejected", "Reported"
- Posts displayed in table format
```

### Step 3: Approve a Post
```
1. Click post row
2. Click "Approve" button
3. Modal opens: "Approve Post"
4. Enter optional moderation notes
5. Click "Approve" button
6. Modal closes
7. Page refreshes
8. Post shows "Approved" status
9. Check browser console: no errors
10. Check Network tab: HTTP 200 response
```

### Step 4: Reject a Post
```
1. Click different post
2. Click "Reject" button
3. Modal opens: "Reject Post" with required reason field
4. Enter rejection reason
5. Click "Reject" button
6. Modal closes
7. Post marked as "Rejected"
8. Post no longer visible to users (verify in user feed)
```

### Step 5: Pin a Post
```
1. Click approved post
2. Click "Pin" button
3. Post moves to TOP of list
4. All pinned posts appear first (descending by pin time)
5. Button changes to "Unpin"
```

### Step 6: Edit a Post
```
1. Click post
2. Click "Edit" button
3. Modal opens with current content
4. Modify text (add "EDITED:" prefix for test)
5. Click "Save"
6. Content updates in list
7. Check DB: `edited_at` timestamp set, `original_content` preserved
```

### Step 7: Ban User
```
1. Click post
2. Click "Ban Author" button
3. Modal opens: "Ban User"
4. Enter duration: 7 days
5. Click "Ban"
6. User appears in "Banned Users" tab
7. User cannot create new posts (test with that user)
8. After 7 days: auto-unbanned (or manual unban)
```

### Step 8: View Reported Posts
```
1. Click "Reported Posts" tab
2. Shows posts users have flagged
3. Click report → details modal
4. Can approve/reject/delete from this tab
```

### Step 9: View Banned Users
```
1. Click "Banned Users" tab
2. Shows all currently banned users
3. Shows reason, ban date, expiration
4. Click "Unban" → user immediately unbanned
5. User can post again
```

## ✨ Success Criteria

All tests pass when:
- ✅ Community Feed tab visible in admin dashboard
- ✅ All post actions work (approve, reject, pin, edit, delete)
- ✅ Ban users functionality works (user cannot post)
- ✅ Non-admin users get 403 Forbidden on endpoints
- ✅ Non-authenticated users get 401 Unauthorized
- ✅ Database records created correctly (moderation_log, user_post_bans)
- ✅ Original content preserved on edits
- ✅ Moderation actions logged with admin ID and timestamp
- ✅ Bans auto-expire after duration
- ✅ No console errors or network failures

---

**Ready to test!** Start with Step 1 above. 🚀
