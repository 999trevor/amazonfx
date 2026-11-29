import { pool } from './src/db.js';

async function testEnrollment() {
  try {
    // Check users
    const [users] = await pool.execute('SELECT id, name, email FROM users');
    console.log('\n👥 Users:');
    console.table(users);
    
    // Check enrollments
    const [enrollments] = await pool.execute(`
      SELECT ce.user_id, u.name as user_name, ce.course_id, c.title as course_title, 
             ce.enrolled_at, ce.completed_at
      FROM course_enrollments ce
      JOIN users u ON ce.user_id = u.id
      JOIN courses c ON ce.course_id = c.id
    `);
    
    console.log('\n📚 Course Enrollments:');
    if (enrollments.length === 0) {
      console.log('   No enrollments yet.');
    } else {
      console.table(enrollments.map(e => ({
        User: e.user_name,
        Course: e.course_title,
        Enrolled: new Date(e.enrolled_at).toLocaleDateString(),
        Completed: e.completed_at ? new Date(e.completed_at).toLocaleDateString() : 'In Progress'
      })));
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

testEnrollment();
