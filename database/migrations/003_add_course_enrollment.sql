-- Add 'professional' level to courses if not exists
ALTER TABLE courses 
MODIFY COLUMN level ENUM('beginner', 'intermediate', 'advanced', 'professional') NOT NULL DEFAULT 'beginner';

-- Insert default courses if they don't exist
INSERT IGNORE INTO courses (id, title, description, level, estimated_minutes, status) VALUES
(1, 'Forex Trading Fundamentals', 'Build a solid foundation in the forex market and learn the basics of trading.', 'beginner', 180, 'published'),
(2, 'Technical Analysis & Market Structure', 'Learn how to read charts, identify key levels, and develop your trading strategies.', 'intermediate', 360, 'published'),
(3, 'Professional Trading & Automation', 'Master advanced strategies, algorithmic trading, and automation for a professional edge.', 'advanced', 600, 'published'),
(4, 'Institutional Trading & Fund Management', 'Learn institutional strategies, fund management, and professional trading operations.', 'professional', 900, 'published');
