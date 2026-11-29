import { pool } from "../src/db.js";

const courses = [
  {
    title: "FOREX TRADING FUNDAMENTALS",
    description: "Build a solid foundation in the forex market and learn the basics of trading.",
    level: "beginner",
    estimated_minutes: 180,
    price: 0,
    is_free: true,
    category: "Forex",
    requirements: "None - Beginners welcome",
    learning_outcomes: "Understand market structure, currency pairs, and basic trading concepts",
  },
  {
    title: "TECHNICAL ANALYSIS & MARKET STRUCTURE",
    description: "Learn how to read charts, identify key levels, and develop your trading strategies.",
    level: "intermediate",
    estimated_minutes: 360,
    price: 100,
    is_free: false,
    category: "Forex",
    requirements: "Basic understanding of forex market recommended",
    learning_outcomes: "Master technical analysis, support/resistance, and smart money concepts",
  },
  {
    title: "PROFESSIONAL TRADING & AUTOMATION",
    description: "Master advanced strategies, algorithmic trading, and automation for a professional edge.",
    level: "advanced",
    estimated_minutes: 600,
    price: 200,
    is_free: false,
    category: "Forex",
    requirements: "Intermediate forex knowledge required",
    learning_outcomes: "Learn algorithmic trading, MetaTrader 5 automation, and professional systems",
  },
  {
    title: "INSTITUTIONAL TRADING & FUND MANAGEMENT",
    description: "Learn institutional strategies, fund management, and professional trading operations.",
    level: "professional",
    estimated_minutes: 900,
    price: 300,
    is_free: false,
    category: "Forex",
    requirements: "Advanced trading experience required",
    learning_outcomes: "Master institutional strategies, portfolio optimization, and fund management",
  },
];

async function seedCourses() {
  try {
    console.log("🌱 Seeding courses...");

    for (const course of courses) {
      // Check if course already exists
      const [[existing]] = await pool.execute(
        `SELECT id FROM courses WHERE title = ?`,
        [course.title]
      );

      if (existing) {
        console.log(`✓ Course already exists: ${course.title}`);
        continue;
      }

      // Insert course
      const [result] = await pool.execute(
        `INSERT INTO courses 
         (title, description, level, estimated_minutes, price, is_free, category, requirements, learning_outcomes, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')`,
        [
          course.title,
          course.description,
          course.level,
          course.estimated_minutes,
          course.price,
          course.is_free,
          course.category,
          course.requirements,
          course.learning_outcomes,
        ]
      );

      console.log(`✓ Created course: ${course.title} (ID: ${result.insertId})`);

      // Create a sample lesson for each course
      await pool.execute(
        `INSERT INTO lessons 
         (course_id, title, content, position, estimated_minutes)
         VALUES (?, ?, ?, ?, ?)`,
        [
          result.insertId,
          `Introduction to ${course.title}`,
          `This is the introduction lesson for the ${course.title} course. Content goes here.`,
          0,
          30,
        ]
      );

      console.log(`✓ Created sample lesson for: ${course.title}`);
    }

    console.log("\n✅ Seeding complete!");
  } catch (error) {
    console.error("❌ Seeding failed:", error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

seedCourses();
