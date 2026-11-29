import { readFileSync } from 'fs';
import { pool } from './src/db.js';

async function runMigration() {
  try {
    const sql = readFileSync('../database/migrations/005_create_community_feed.sql', 'utf8');
    const statements = sql.split(';').filter(s => s.trim());
    
    for (const statement of statements) {
      if (statement.trim()) {
        await pool.execute(statement);
        console.log('✓ Executed:', statement.substring(0, 60) + '...');
      }
    }
    
    console.log('\n✅ Community feed migration completed!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    process.exit(1);
  }
}

runMigration();
