# 📰 Community Feed - Complete Guide

## Overview
The Community Feed is a social platform where Amazon FX Academy members can share insights, ask questions, and learn from each other's trading experiences.

---

## ✨ Features

### 1. **Post Types**
Members can create different types of posts:

| Type | Icon | Purpose | Color |
|------|------|---------|-------|
| 💬 Text | Text | General discussions, thoughts | Gold (#d4a574) |
| 📊 Analysis | Analysis | Market analysis, chart reviews | Green (#4CAF50) |
| ❓ Question | Question | Ask trading questions | Blue (#2196F3) |
| 📚 Lesson | Lesson | Share trading lessons | Orange (#FF9800) |
| 📄 Resource | Resource | Educational resources, links | Purple (#9C27B0) |

### 2. **Post Features**
- ✅ Publish text posts
- ✅ Share forex market analysis
- ✅ Upload chart screenshots (via URL)
- ✅ Share trading lessons
- ✅ Ask questions
- ✅ Rich text content
- ✅ Post categorization

### 3. **Engagement Features**
- 👍 **React to posts** (Like system)
- 💬 **Comment on posts** (Real-time comments)
- 🔖 **Bookmark useful posts** (Save for later)
- 🚩 **Report inappropriate content** (Community moderation)

### 4. **Safety Features**
- 🛡️ Report system with multiple reasons
- 🔒 Auto-hide posts after 5 reports
- 📝 Report descriptions for context
- ⚖️ Admin review system ready

---

## 🎯 How to Use

### Creating a Post

1. **Navigate to Community Feed**
   - URL: `/community`
   - Or click "Community" in navigation

2. **Select Post Type**
   - Choose from: Text, Analysis, Question, Lesson, Resource
   - Each type has a distinct color badge

3. **Write Your Content**
   - Type your message in the text area
   - Add image URL if sharing charts/screenshots
   - Minimum: Non-empty content required

4. **Click "PUBLISH POST"**
   - Post appears instantly in the feed
   - Visible to all community members

### Interacting with Posts

#### React to Posts:
- Click the 👍 button
- Increases reaction count
- One reaction per user per post

#### Comment on Posts:
- Click the 💬 button to expand comments
- Type your comment in the input field
- Press Enter or click "Post"
- Comments appear chronologically

#### Bookmark Posts:
- Click the 🔖 button
- Post saved to your bookmarks
- Access later from "My Bookmarks" (coming soon)

#### Report Posts:
- Click the 🚩 button
- Select reason: Spam, Misleading, Inappropriate, Scam, Other
- Add optional description
- Submit report
- Post hidden after 5 reports

---

## 🗄️ Database Schema

### `posts` table
```sql
id              - Post ID
user_id         - Author's user ID
content         - Post content (text)
post_type       - Type: text, analysis, question, lesson, resource
image_url       - Optional chart/screenshot URL
is_reported     - Hidden if TRUE (5+ reports)
report_count    - Number of reports
created_at      - Timestamp
```

### `post_reactions` table
```sql
id              - Reaction ID
post_id         - Which post
user_id         - Who reacted
reaction_type   - Type: like, love, insightful, helpful
created_at      - When
```

### `post_comments` table
```sql
id              - Comment ID
post_id         - Which post
user_id         - Who commented
content         - Comment text
created_at      - When
```

### `post_bookmarks` table
```sql
id              - Bookmark ID
post_id         - Which post
user_id         - Who bookmarked
created_at      - When
```

### `post_reports` table
```sql
id              - Report ID
post_id         - Which post
user_id         - Who reported
reason          - spam, misleading, inappropriate, scam, other
description     - Optional details
created_at      - When
```

---

## 🔌 API Endpoints

### GET /api/community/posts
Get all posts (community feed)

**Query Parameters:**
- `limit` (default: 20)
- `offset` (default: 0)

**Response:**
```json
{
  "posts": [
    {
      "id": 1,
      "content": "Just learned about SMC concepts!",
      "post_type": "lesson",
      "image_url": "https://...",
      "created_at": "2026-10-27T...",
      "user_id": 1,
      "user_name": "John Trader",
      "reaction_count": 5,
      "comment_count": 3
    }
  ]
}
```

### POST /api/community/posts
Create a new post (requires auth)

**Request:**
```json
{
  "content": "Market showing bullish divergence...",
  "postType": "analysis",
  "imageUrl": "https://example.com/chart.png"
}
```

### POST /api/community/posts/:postId/react
React to a post (requires auth)

**Request:**
```json
{
  "reactionType": "like"
}
```

### DELETE /api/community/posts/:postId/react
Remove reaction (requires auth)

### GET /api/community/posts/:postId/comments
Get comments for a post

### POST /api/community/posts/:postId/comments
Add comment (requires auth)

**Request:**
```json
{
  "content": "Great analysis!"
}
```

### POST /api/community/posts/:postId/bookmark
Bookmark a post (requires auth)

### DELETE /api/community/posts/:postId/bookmark
Remove bookmark (requires auth)

### GET /api/community/bookmarks
Get user's bookmarked posts (requires auth)

### POST /api/community/posts/:postId/report
Report a post (requires auth)

**Request:**
```json
{
  "reason": "misleading",
  "description": "Inaccurate information about support levels"
}
```

---

## 🎨 UI Design

### Color Scheme
- **Background**: Black (#000)
- **Cards**: Dark (#0a0a0a)
- **Borders**: Gray (#222)
- **Primary**: Gold (#d4a574)
- **Text**: White/Gray

### Post Type Colors
- **Text**: Gold (#d4a574)
- **Analysis**: Green (#4CAF50)
- **Question**: Blue (#2196F3)
- **Lesson**: Orange (#FF9800)
- **Resource**: Purple (#9C27B0)

### Components
- Avatar circles with initials
- Colored post type badges
- Reaction counters
- Comment threads
- Report modal with red theme

---

## 🧪 Testing the System

### Test Creating Posts:

1. **Login** to your account
2. **Navigate** to `/community`
3. **Select** "📊 Analysis"
4. **Type**: "EUR/USD showing strong support at 1.0800"
5. **Add image** (optional): URL to chart screenshot
6. **Click** "PUBLISH POST"
7. **Verify** post appears in feed

### Test Reactions:

1. **Click** 👍 on any post
2. **Check** reaction count increases
3. **Click** again to remove (future feature)

### Test Comments:

1. **Click** 💬 on a post
2. **Type** a comment
3. **Press** Enter or click "Post"
4. **Verify** comment appears

### Test Bookmarks:

1. **Click** 🔖 on a useful post
2. **Check** alert: "Post bookmarked!"
3. **Verify** in database:
   ```sql
   SELECT * FROM post_bookmarks WHERE user_id = YOUR_ID;
   ```

### Test Reports:

1. **Click** 🚩 on a post
2. **Select** reason (e.g., "Spam")
3. **Add** description (optional)
4. **Submit** report
5. **Verify** alert confirms submission

---

## 📊 Analytics & Moderation

### Post Engagement Metrics
- Reaction counts per post
- Comment counts per post
- Bookmark counts (tracked)
- Report counts (for moderation)

### Moderation System
- Posts with 5+ reports automatically hidden
- `is_reported = TRUE` in database
- Admin can review reported posts
- Restore or permanently remove

### Future Enhancements
- [ ] Edit posts
- [ ] Delete own posts
- [ ] Share posts
- [ ] Hashtags/tags
- [ ] Trending posts
- [ ] User profiles
- [ ] Follow users
- [ ] Notifications
- [ ] Direct messages
- [ ] Post search
- [ ] Filter by post type

---

## 🚀 Accessing the Community

### URLs:
- **Frontend**: http://localhost:5173/community
- **API Base**: http://localhost:4000/api/community

### Navigation:
Add a link to your navigation menu:
```tsx
<Link to="/community">📰 Community</Link>
```

---

## 🔒 Security & Permissions

### Authentication Required For:
- ✅ Creating posts
- ✅ Reacting to posts
- ✅ Commenting
- ✅ Bookmarking
- ✅ Reporting

### Public Access (No Auth):
- ✅ Viewing posts
- ✅ Reading comments
- ✅ Browsing feed

### Safety Measures:
- Content validation (non-empty)
- SQL injection prevention (parameterized queries)
- One reaction per user per post
- One report per user per post
- Auto-moderation at 5 reports

---

## 💡 Best Practices

### For Posts:
- ✅ Be respectful and constructive
- ✅ Share accurate information
- ✅ Include chart screenshots when analyzing
- ✅ Use appropriate post type
- ✅ Keep content relevant to trading

### For Comments:
- ✅ Add value to the discussion
- ✅ Ask clarifying questions
- ✅ Share your experience
- ✅ Be helpful to beginners

### For Reports:
- ✅ Only report genuine violations
- ✅ Provide context in description
- ✅ Don't abuse the report system
- ✅ Help maintain community standards

---

## 🎓 Ready to Connect!

The Community Feed is fully functional with:
- ✅ Post creation (5 types)
- ✅ Reactions (likes)
- ✅ Comments system
- ✅ Bookmarks
- ✅ Reporting system
- ✅ Beautiful UI
- ✅ Real-time updates
- ✅ Mobile responsive

**Start connecting:** http://localhost:5173/community 🚀
