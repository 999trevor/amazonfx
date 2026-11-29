# Class Resources & Livestream System - Quick Start Guide

## 🚀 Quick Access

### Admin Panel
**URL:** http://localhost:5173/admin
1. Click "Classes" tab
2. Select any class from the list
3. Two new buttons appear:
   - **"Manage Resources"** (green) → Upload materials
   - **"Schedule Livestream"** (purple) → Schedule sessions

### User Dashboard
**URL:** http://localhost:5173/dashboard
1. Click "Classes" tab
2. Click on any class card
3. In the modal, scroll down to see:
   - **"Resources"** tab → Download materials
   - **"Livestreams"** tab → Join sessions

---

## 📥 Admin: Upload Resources

```
Admin Dashboard
  → Classes tab
    → Select class
      → Click "Manage Resources" button
        → Click "+ Add Resource"
          → Fill form:
             • Title (required)
             • File Type (PDF, Document, Image, Video, Spreadsheet, Other)
             • File URL (required)
             • File Size MB (optional)
             • Description (optional)
             • Public checkbox (default: checked)
          → Click "Add Resource"
```

**Supported File Types:**
- 📄 PDF
- 📝 Document (Word, etc)
- 🖼️ Image (JPG, PNG, etc)
- 🎥 Video
- 📊 Spreadsheet (Excel, etc)
- 📦 Other

---

## 🎥 Admin: Schedule Livestream

```
Admin Dashboard
  → Classes tab
    → Select class
      → Click "Schedule Livestream" button
        → Click "+ Schedule Livestream"
          → Fill form:
             • Title (required)
             • Stream Provider (YouTube, Twitch, Zoom, Jitsi, Custom)
             • Start Time (required)
             • End Time (required, must be after start)
             • Stream URL (optional)
             • Description (optional)
             • Checkboxes:
               ✓ Allow Comments
               ✓ Allow Q&A
               ✓ Public
          → Click "Schedule Livestream"
```

**Supported Providers:**
- 📺 YouTube
- 🎮 Twitch
- 👥 Zoom
- 💻 Jitsi
- 🎯 Custom

---

## 📥 User: Download Resources

```
User Dashboard
  → Classes tab
    → Click class card
      → Modal opens
        → Scroll to "Resources & Livestreams"
          → Click "Resources" tab
            → See resource list
              → Click "⬇️ Download" on any resource
```

**What You See:**
- File type icon (📄 📝 🖼️ 🎥 📊 📦)
- Resource name and description
- File size and download count
- Public/private indicator

---

## 🎥 User: Join Livestream

```
User Dashboard
  → Classes tab
    → Click class card
      → Modal opens
        → Scroll to "Resources & Livestreams"
          → Click "Livestreams" tab
            → See livestream list
              → For LIVE streams: Click "🔴 Join Now"
              → For UPCOMING: Click "📅 Set Reminder"
              → For ENDED: Click "📹 Replay"
```

**Livestream Player:**
- Full embedded player (YouTube/Twitch)
- Stream info cards (status, provider, viewers)
- Recording playback button
- Join livestream button

---

## 🔑 Key Features

### For Admins

| Feature | How to Use |
|---------|-----------|
| Upload Resources | Select class → "Manage Resources" → "+ Add Resource" |
| Delete Resource | Select class → "Manage Resources" → Click "Delete" |
| Schedule Livestream | Select class → "Schedule Livestream" → "+ Schedule Livestream" |
| Delete Livestream | Select class → "Schedule Livestream" → Click "Delete" |
| Track Downloads | View download counter on resource list |
| Monitor Viewership | View viewer count on livestream list |

### For Users

| Feature | How to Use |
|---------|-----------|
| View Resources | Click class → "Resources" tab |
| Download Materials | Click "⬇️ Download" button |
| Browse Livestreams | Click class → "Livestreams" tab |
| Join Live Session | Click "🔴 Join Now" on live stream |
| Watch Recording | Click "📹 Replay" on ended stream |

---

## 📊 Resource Types

### Supported Formats
| Type | Icon | Best For |
|------|------|----------|
| PDF | 📄 | Documents, slides, notes |
| Document | 📝 | Word files, essays, guides |
| Image | 🖼️ | Diagrams, charts, screenshots |
| Video | 🎥 | Tutorials, demonstrations |
| Spreadsheet | 📊 | Data, calculations, analysis |
| Other | 📦 | Any other file type |

---

## 🌐 Livestream Providers

### Embedded Support
- **YouTube** - Full embedded player
- **Twitch** - Full embedded player

### Link-Based Support
- **Zoom** - Opens in new tab
- **Jitsi** - Opens in new tab
- **Custom** - Opens your custom stream URL

---

## 🔒 Access Levels

### Public Resources
- Visible to all enrolled students
- Can be downloaded by logged-in users
- Download count is tracked

### Private Resources
- Visible only to admin
- Can be toggled to public anytime
- Useful for draft/work-in-progress materials

### Public Livestreams
- Visible to all enrolled students
- Users can join and view
- Recordings can be shared

### Private Livestreams
- Visible only to admin
- Can be toggled to public anytime

---

## 💡 Tips & Tricks

### For Admins

1. **Organize by Type**
   - Upload all PDFs first (study guides)
   - Then videos (tutorials)
   - Finally other resources

2. **Schedule Livestreams Early**
   - Schedule a month in advance
   - Set descriptions and enable features
   - Users see upcoming livestreams

3. **Use Descriptions**
   - Add context to resources
   - Explain what students should expect
   - Helps users find what they need

4. **Test URLs Before Uploading**
   - Verify file URLs work
   - Check livestream URLs open correctly
   - Ensure videos play properly

### For Users

1. **Download Everything**
   - Download resources early
   - Don't wait until needed
   - Better to have and not need

2. **Set Reminders**
   - Click "Set Reminder" for upcoming streams
   - Check back a few minutes before
   - Have your questions ready

3. **Watch Recordings**
   - Miss a livestream? Watch the replay
   - Can pause, rewind, speed up
   - No time limit on viewing

---

## 🆘 Troubleshooting

### Resource Upload Issues
**Problem:** "Failed to add resource"
- **Solution:** Check file URL is valid and accessible
- **Solution:** Verify file URL starts with https://

### Livestream Join Issues
**Problem:** "Stream not loading"
- **Solution:** Check stream URL is correct
- **Solution:** Verify YouTube/Twitch link format
- **Solution:** For custom streams, check link opens

### Download Issues
**Problem:** "Download not starting"
- **Solution:** Ensure you're logged in
- **Solution:** Check pop-ups aren't blocked
- **Solution:** Try different file

---

## 📞 Support

### Check System Status
- API Health: http://localhost:4000/api/health
- Frontend: http://localhost:5173
- Database: MySQL amazonfx database

### Common Issues
- **Button not appearing?** Refresh page
- **Component not loading?** Check browser console
- **Database error?** Verify MySQL is running

---

## 🎯 Next Steps

1. **Set Up Your First Class**
   - Create a test class if needed
   - Upload a sample resource
   - Schedule a test livestream

2. **Share With Users**
   - Tell students about resources
   - Announce upcoming livestreams
   - Encourage material downloads

3. **Gather Feedback**
   - Monitor download counts
   - Check livestream viewership
   - Ask users about improvements

---

## 📚 Full Documentation

For comprehensive details, see:
- **Testing Report:** `CLASS_RESOURCES_LIVESTREAM_TESTING.md`
- **API Endpoints:** Check testing report for full API list
- **Component Code:** Frontend components in `app/components/`

---

**Last Updated:** October 29, 2026  
**Status:** ✅ Production Ready
