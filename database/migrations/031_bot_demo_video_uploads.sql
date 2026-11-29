ALTER TABLE bot_products
  ADD COLUMN demo_video_file_key VARCHAR(52) NULL AFTER demo_video_url,
  ADD COLUMN demo_video_file_name VARCHAR(120) NULL AFTER demo_video_file_key;
