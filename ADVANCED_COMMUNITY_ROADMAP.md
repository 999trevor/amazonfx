# 🚀 Advanced Community Features Roadmap

## Current Status
✅ **Foundation Complete:**
- 5 community tables with full schema
- 11 backend API endpoints
- Single-page community feed UI
- Post reactions, comments, bookmarks, reporting
- Auto-moderation at 5 reports

---

## Phase 1: User Profiles & Social (Week 1)

### 1.1 User Profiles
**Database Changes:**
```sql
-- Add to users table or create user_profiles table
ALTER TABLE users ADD COLUMN bio VARCHAR(500);
ALTER TABLE users ADD COLUMN avatar_url VARCHAR(500);
ALTER TABLE users ADD COLUMN trading_focus ENUM('forex','crypto','indices','commodities');
ALTER TABLE users ADD COLUMN experience_level ENUM('beginner','intermediate','advanced','expert');
ALTER TABLE users ADD COLUMN created_at TIMESTAMP;
```

**New Tables:**
```sql
CREATE TABLE user_follows (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  follower_id BIGINT UNSIGNED NOT NULL,
  following_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_follow (follower_id, following_id),
  FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE user_stats (
  user_id BIGINT UNSIGNED PRIMARY KEY,
  post_count INT DEFAULT 0,
  comment_count INT DEFAULT 0,
  reaction_count INT DEFAULT 0,
  follower_count INT DEFAULT 0,
  following_count INT DEFAULT 0,
  helpful_posts INT DEFAULT 0,
  last_active_at TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

**Backend Endpoints:**
```javascript
// GET /api/users/:userId/profile - User profile with stats
// PUT /api/users/:userId/profile - Update profile
// GET /api/users/:userId/posts - All posts by user
// POST /api/users/:userId/follow - Follow user
// DELETE /api/users/:userId/follow - Unfollow user
// GET /api/users/:userId/followers - List followers
// GET /api/users/:userId/following - List following
// GET /api/users/:userId/insights - Trading insights & stats
```

**Frontend Components:**
- UserProfile.tsx - Full profile page with stats
- UserCard.tsx - Compact user preview (for follows, mentions)
- FollowButton.tsx - Follow/unfollow toggle
- UsersList.tsx - Followers/following list

### 1.2 Follow System
- Add follow counts to user stats
- Update stats on follow/unfollow actions
- Display "People you might know" suggestions
- Show follower badges on posts

---

## Phase 2: Discussion Forums & Threads (Week 2)

### 2.1 Threading & Discussions
**New Tables:**
```sql
CREATE TABLE discussion_threads (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  category ENUM('market_analysis','trading_strategies','news_and_events','tools_and_resources','general_discussion') NOT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  view_count INT DEFAULT 0,
  reply_count INT DEFAULT 0,
  last_reply_at TIMESTAMP,
  is_pinned BOOLEAN DEFAULT FALSE,
  is_locked BOOLEAN DEFAULT FALSE,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
  KEY idx_category (category),
  KEY idx_created (created_at DESC),
  KEY idx_pinned (is_pinned)
);

CREATE TABLE discussion_replies (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  thread_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  content TEXT NOT NULL,
  reply_to_id BIGINT UNSIGNED, -- For nested replies
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  is_solution BOOLEAN DEFAULT FALSE, -- Mark best answer
  helpful_count INT DEFAULT 0,
  FOREIGN KEY (thread_id) REFERENCES discussion_threads(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (reply_to_id) REFERENCES discussion_replies(id) ON DELETE SET NULL,
  KEY idx_thread (thread_id),
  KEY idx_created (created_at)
);

CREATE TABLE thread_subscriptions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  thread_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_subscription (thread_id, user_id),
  FOREIGN KEY (thread_id) REFERENCES discussion_threads(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

**Backend Endpoints:**
```javascript
// Forum Management
// GET /api/forums - List all forums by category
// GET /api/forums/:category/threads - Threads in category
// POST /api/forums/:category/threads - Create new thread
// GET /api/forums/threads/:threadId - Thread detail with replies
// PUT /api/forums/threads/:threadId - Update thread (owner only)
// DELETE /api/forums/threads/:threadId - Delete thread (owner/admin)

// Replies
// POST /api/forums/threads/:threadId/replies - Add reply
// PUT /api/forums/replies/:replyId - Update reply (owner only)
// DELETE /api/forums/replies/:replyId - Delete reply (owner/admin)
// POST /api/forums/replies/:replyId/mark-solution - Mark as solution

// Subscriptions
// POST /api/forums/threads/:threadId/subscribe - Subscribe to thread
// DELETE /api/forums/threads/:threadId/subscribe - Unsubscribe
// GET /api/forums/threads/:threadId/subscribers - List subscribers

// Search & Filter
// GET /api/forums/search?query=xxx - Full-text search
// GET /api/forums/trending - Most active threads
```

**Frontend Components:**
- ForumLanding.tsx - Category overview
- ThreadList.tsx - List of threads with filters/sort
- ThreadDetail.tsx - Full thread view with nested replies
- CreateThread.tsx - New thread form
- ReplyForm.tsx - Add/edit reply with markdown
- SolutionBadge.tsx - Mark best answer

### 2.2 Advanced Features
- Thread subscriptions (email notifications when replied)
- Mark solution (voting up best answers)
- Thread locking by moderators
- Sticky/pinned important threads
- Full-text search across threads/replies
- Trending threads algorithm (activity-based)

---

## Phase 3: Notifications & Real-Time (Week 3)

### 3.1 Notification System
**New Table:**
```sql
CREATE TABLE notifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  actor_id BIGINT UNSIGNED, -- Who triggered notification
  type ENUM('comment','reaction','follow','reply','mention','thread_reply','solution') NOT NULL,
  related_id BIGINT UNSIGNED, -- Post/comment/thread ID
  message TEXT,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_user (user_id),
  KEY idx_read (is_read),
  KEY idx_created (created_at DESC)
);

CREATE TABLE user_preferences (
  user_id BIGINT UNSIGNED PRIMARY KEY,
  notify_comments BOOLEAN DEFAULT TRUE,
  notify_reactions BOOLEAN DEFAULT TRUE,
  notify_follows BOOLEAN DEFAULT TRUE,
  notify_thread_replies BOOLEAN DEFAULT TRUE,
  notify_mentions BOOLEAN DEFAULT TRUE,
  email_digest ENUM('realtime','daily','weekly','never') DEFAULT 'daily',
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

**Backend Endpoints:**
```javascript
// Notifications
// GET /api/notifications - Get user notifications
// GET /api/notifications/unread - Get unread count
// POST /api/notifications/:id/read - Mark as read
// POST /api/notifications/read-all - Mark all as read
// DELETE /api/notifications/:id - Delete notification

// Preferences
// GET /api/user/notification-preferences - Get preferences
// PUT /api/user/notification-preferences - Update preferences
```

**Frontend Components:**
- NotificationBell.tsx - Bell icon with unread count (navbar)
- NotificationCenter.tsx - Full notification panel
- NotificationItem.tsx - Individual notification
- NotificationPreferences.tsx - Settings for notification types

### 3.2 WebSocket Real-Time Updates
```javascript
// Socket events:
// 'new_comment' - When post gets comment
// 'new_reaction' - When post gets reaction
// 'new_thread_reply' - When thread gets reply
// 'user_followed' - When user gets followed
// 'post_mentioned' - When user mentioned
```

---

## Phase 4: Content Moderation & Admin Tools (Week 4)

### 4.1 Moderation Dashboard
**New Tables:**
```sql
CREATE TABLE moderation_reports (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reportable_type ENUM('post','comment','user','thread','reply') NOT NULL,
  reportable_id BIGINT UNSIGNED NOT NULL,
  reported_by BIGINT UNSIGNED NOT NULL,
  reason ENUM('spam','misleading','inappropriate','scam','harassment','other') NOT NULL,
  description TEXT,
  status ENUM('pending','reviewing','resolved','dismissed') DEFAULT 'pending',
  reviewed_by BIGINT UNSIGNED,
  action_taken ENUM('warning','hide','delete','ban','none'),
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMP,
  FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_status (status),
  KEY idx_created (created_at DESC)
);

CREATE TABLE user_warnings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  warning_type ENUM('verbal','formal','suspension','ban') NOT NULL,
  reason TEXT,
  issued_by BIGINT UNSIGNED NOT NULL,
  expires_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE community_guidelines (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  accepted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  version INT DEFAULT 1,
  UNIQUE KEY uq_user_version (user_id, version),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

**Backend Endpoints:**
```javascript
// Admin Moderation
// GET /api/admin/moderation/reports - List all reports
// GET /api/admin/moderation/reports/:id - Report details
// POST /api/admin/moderation/reports/:id/review - Review report
// POST /api/admin/moderation/reports/:id/dismiss - Dismiss report
// DELETE /api/admin/moderation/content/:type/:id - Remove content
// POST /api/admin/moderation/users/:userId/warn - Issue warning
// POST /api/admin/moderation/users/:userId/ban - Ban user
// GET /api/admin/moderation/users/:userId/warnings - User warnings
```

**Frontend Components:**
- ModerationDashboard.tsx - Main moderation panel
- ReportsList.tsx - List of pending reports
- ReportDetail.tsx - Review specific report
- UserWarnings.tsx - Warning history
- ContentReview.tsx - Preview flagged content

### 4.2 Community Guidelines
- Acceptance modal on first post
- Version tracking for guideline updates
- Admin ability to create/edit guidelines

---

## Phase 5: Advanced Social Features (Week 5)

### 5.1 Mentions & Tagging
```sql
-- Add to posts/comments tables:
ALTER TABLE posts ADD COLUMN mentions LONGTEXT; -- JSON array of mentioned user IDs
ALTER TABLE post_comments ADD COLUMN mentions LONGTEXT;

CREATE TABLE post_tags (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  post_id BIGINT UNSIGNED NOT NULL,
  tag VARCHAR(50) NOT NULL,
  created_at TIMESTAMP,
  UNIQUE KEY uq_post_tag (post_id, tag),
  FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
  KEY idx_tag (tag)
);
```

**Features:**
- @mention system with autocomplete
- Hashtag support with trending
- Tag-based post filtering
- Saved searches for tags

### 5.2 Direct Messaging
```sql
CREATE TABLE direct_messages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sender_id BIGINT UNSIGNED NOT NULL,
  recipient_id BIGINT UNSIGNED NOT NULL,
  content TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
  KEY idx_recipient (recipient_id),
  KEY idx_created (created_at DESC)
);

CREATE TABLE message_conversations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user1_id BIGINT UNSIGNED NOT NULL,
  user2_id BIGINT UNSIGNED NOT NULL,
  last_message_at TIMESTAMP,
  UNIQUE KEY uq_users (LEAST(user1_id, user2_id), GREATEST(user1_id, user2_id)),
  FOREIGN KEY (user1_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (user2_id) REFERENCES users(id) ON DELETE CASCADE
);
```

**Backend Endpoints:**
```javascript
// GET /api/messages/conversations - List conversations
// GET /api/messages/conversations/:userId - Conversation with user
// POST /api/messages/send - Send message
// GET /api/messages/:id/read - Mark message as read
// POST /api/messages/:id/delete - Delete message
// GET /api/messages/unread-count - Unread messages count
```

**Frontend Components:**
- MessagesPanel.tsx - Conversation list
- ChatWindow.tsx - Chat with user
- MessageInput.tsx - Send message form

### 5.3 Reputation & Badges
```sql
CREATE TABLE user_badges (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  badge_type ENUM('helpful','insightful','consistent_contributor','trusted','expert','moderator') NOT NULL,
  awarded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_badge (user_id, badge_type),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

**Badge Types:**
- 🟢 **Helpful** - 50+ helpful reactions
- 💡 **Insightful** - 100+ insightful reactions
- ⭐ **Consistent Contributor** - Posted 50+ times
- 🛡️ **Trusted** - No reports/warnings
- 👑 **Expert** - Tagged as expert by moderators
- 🔨 **Moderator** - Admin-assigned

---

## Phase 6: Analytics & Trending (Week 6)

### 6.1 Analytics Dashboard
**Metrics to Track:**
- Top posts (by engagement)
- Most active users
- Trending topics
- Community growth
- Post type distribution
- Peak activity times

**Backend Endpoints:**
```javascript
// GET /api/analytics/trending-posts - Top posts (24h, 7d, 30d)
// GET /api/analytics/trending-topics - Popular tags/topics
// GET /api/analytics/top-users - Most active users
// GET /api/analytics/engagement - Overall community engagement
// GET /api/analytics/growth - Signup/post growth rate
```

**Frontend Components:**
- TrendingFeed.tsx - Trending posts/topics
- AnalyticsDashboard.tsx - Community analytics
- TopUsers.tsx - Leaderboard

### 6.2 Smart Recommendations
- "People you might know" based on posts read
- "Recommended posts" based on post type preference
- "Trending in your interest area"
- Content discovery based on follows

---

## Implementation Timeline

| Week | Phase | Key Deliverables | Tasks |
|------|-------|------------------|-------|
| 1 | Profiles | User profiles, follow system | 3 tables, 7 endpoints, 4 components |
| 2 | Forums | Discussion threads, replies | 3 tables, 10 endpoints, 6 components |
| 3 | Notifications | Real-time updates | 2 tables, 5 endpoints, 3 components |
| 4 | Moderation | Admin tools, content review | 3 tables, 6 endpoints, 5 components |
| 5 | Social | Mentions, DMs, badges | 4 tables, 8 endpoints, 5 components |
| 6 | Analytics | Trending, recommendations | Views, 4 endpoints, 3 components |

**Total:**
- **16 new database tables/views**
- **40+ new API endpoints**
- **26 new React components**
- **Production-ready community platform**

---

## Technical Stack (Unchanged)
- Backend: Node.js + Express + MySQL
- Frontend: React + TypeScript + React Router
- Real-time: Socket.io for WebSocket events
- Database: MySQL with optimized indexes

---

## Success Metrics
- ✅ 80%+ user engagement in forums
- ✅ Average thread length > 5 replies
- ✅ Response time < 200ms for all endpoints
- ✅ Zero moderation queue (< 4 hours review time)
- ✅ 95%+ notification delivery success
- ✅ User retention +35% with social features

---

## Security Considerations
- XSS prevention: Sanitize all user input display
- CSRF protection: Validate tokens on state-changing requests
- Rate limiting: 60 requests/min per user
- Spam detection: Hash-based duplicate post detection
- Privacy: Never expose email addresses in profiles
- Moderation: All deletions are soft-deletes (audit trail)

---

## Next Steps
1. ✅ Review and approve roadmap
2. Create database schema migration files
3. Implement Phase 1 (User Profiles)
4. Test endpoints with Postman
5. Build React components
6. Integration testing
7. Performance optimization
8. Production deployment

**Ready to build the most engaging trading community! 🚀**
