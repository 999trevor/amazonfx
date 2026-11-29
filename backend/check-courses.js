import { pool } from './src/db.js';

async function checkCourses() {
  try {
    const [courses] = await pool.execute('SELECT * FROM courses');
    console.log('\n📚 Courses in database:');
    console.table(courses.map(c => ({
      ID: c.id,
      Title: c.title,
      Level: c.level,
      Status: c.status,
      Minutes: c.estimated_minutes
    })));
    
    const [enrollments] = await pool.execute('SELECT COUNT(*) as count FROM course_enrollments');
    console.log(`\n✅ Total enrollments: ${enrollments[0].count}`);
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkCourses();
