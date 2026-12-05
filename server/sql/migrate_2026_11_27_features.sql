-- 2026-11-27 功能升级迁移：聪明复习 / 目标 / 自建词本 / 连续奖励
-- 对已有数据库执行：mysql -u root -p ayden_playworld < sql/migrate_2026_11_27_features.sql
-- 全新库无需执行，schema.sql 已包含这些列。可重复执行，不会重复加列。

DELIMITER $$

DROP PROCEDURE IF EXISTS add_feature_columns $$
CREATE PROCEDURE add_feature_columns()
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'word_memory') THEN
    ALTER TABLE users ADD COLUMN word_memory JSON NULL COMMENT '每个词的复习状态';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'review_limit') THEN
    ALTER TABLE users ADD COLUMN review_limit INT NOT NULL DEFAULT 15;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'exam_date') THEN
    ALTER TABLE users ADD COLUMN exam_date DATE NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'target_score') THEN
    ALTER TABLE users ADD COLUMN target_score INT NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'custom_words') THEN
    ALTER TABLE users ADD COLUMN custom_words JSON NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'score_history') THEN
    ALTER TABLE users ADD COLUMN score_history JSON NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'streak_rewards') THEN
    ALTER TABLE users ADD COLUMN streak_rewards JSON NULL;
  END IF;
END $$

DELIMITER ;

CALL add_feature_columns();
DROP PROCEDURE IF EXISTS add_feature_columns;
