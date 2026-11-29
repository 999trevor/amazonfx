-- Add price fields to courses
ALTER TABLE courses 
ADD COLUMN IF NOT EXISTS price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS is_free BOOLEAN NOT NULL DEFAULT TRUE;

-- Add payment fields to course_enrollments
ALTER TABLE course_enrollments
ADD COLUMN IF NOT EXISTS payment_status ENUM('free', 'pending', 'completed', 'failed') NOT NULL DEFAULT 'free',
ADD COLUMN IF NOT EXISTS payment_amount DECIMAL(10, 2) NULL DEFAULT NULL,
ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50) NULL DEFAULT NULL,
ADD COLUMN IF NOT EXISTS transaction_id VARCHAR(255) NULL DEFAULT NULL;

-- Update existing courses with prices
UPDATE courses SET price = 0.00, is_free = TRUE WHERE id = 1;
UPDATE courses SET price = 100.00, is_free = FALSE WHERE id = 2;
UPDATE courses SET price = 200.00, is_free = FALSE WHERE id = 3;
UPDATE courses SET price = 300.00, is_free = FALSE WHERE id = 4;
