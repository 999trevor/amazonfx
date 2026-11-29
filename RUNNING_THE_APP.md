# 🚀 How to Run Your App

## Prerequisites
- Node.js installed
- MySQL running with `amazonfx` database
- Backend and frontend dependencies installed

---

## Start Backend

```bash
cd backend
npm start
```

**Expected output:**
```
Server running on http://localhost:4000
Database connection successful
```

---

## Start Frontend

```bash
cd frontend
npm run dev
```

**Expected output:**
```
VITE v... ready in ... ms
➜  Local:   http://localhost:5173/
```

---

## Build Frontend (Optional)

```bash
cd frontend
npm run build
```

**Note:** Always `cd frontend` first, not `cd frontend && npm run build` from root

---

## Access Your App

- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:4000
- **Database:** mysql -u root amazonfx

---

## Verify Everything Works

### 1. Check Backend Health
```bash
curl http://localhost:4000/api/health
```

### 2. Check Frontend Build
```bash
cd frontend
npm run build
```

### 3. Sign In
- Go to http://localhost:5173
- Click "Sign in"
- Create account or login

### 4. Test Dashboard
- Go to Dashboard
- Click **💬 Community** tab
- See trending threads

### 5. Test Security
- Sign out
- Try to visit http://localhost:5173/dashboard
- Should redirect to login ✅

---

## Available Scripts

### Frontend
```bash
cd frontend

npm run dev         # Start dev server
npm run build       # Build for production
npm run preview     # Preview production build
npm run type-check  # Check TypeScript types
```

### Backend
```bash
cd backend

npm start           # Start server
npm test            # Run tests
npm run lint        # Lint code
```

---

## Troubleshooting

### "Missing script: build" error
**Problem:** Running from root directory  
**Solution:** 
```bash
cd frontend  # Move to frontend folder first
npm run build
```

### "Cannot find module" error
**Problem:** Dependencies not installed  
**Solution:**
```bash
cd frontend
npm install
```

### "Port 5173 already in use"
**Problem:** Another process using the port  
**Solution:**
```bash
lsof -i :5173  # Find process
kill -9 <PID>  # Kill it
npm run dev    # Try again
```

### "Cannot connect to database"
**Problem:** MySQL not running  
**Solution:**
```bash
# Start MySQL
mysql.server start  # macOS
# or
service mysql start # Linux
# or
mysqld              # Windows
```

---

## Quick Start (Copy & Paste)

### Terminal 1 - Backend
```bash
cd /home/amazon-bernice/Desktop/FX-main/backend
npm start
```

### Terminal 2 - Frontend
```bash
cd /home/amazon-bernice/Desktop/FX-main/frontend
npm run dev
```

### Terminal 3 - MySQL (if needed)
```bash
mysql -u root amazonfx
```

---

**Your app is now running!** 🎉

Visit: http://localhost:5173
