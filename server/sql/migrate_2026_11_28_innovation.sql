-- 2026-11-28 创新功能迁移：费曼回讲 / 错因体检 / 分支故事 / 孩子出题 / 单词寻宝 / 每日通关 / 宠物技能
-- 对已有数据库执行：mysql -u root -p ayden_playworld < sql/migrate_2026_11_28_innovation.sql
-- 全新库无需执行，schema.sql 已包含这些列。可重复执行，不会重复加列。

DELIMITER $$

DROP PROCEDURE IF EXISTS add_innovation_columns $$
CREATE PROCEDURE add_innovation_columns()
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'teach_back') THEN
    ALTER TABLE users ADD COLUMN teach_back JSON NULL COMMENT '费曼回讲记录';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'error_tags') THEN
    ALTER TABLE users ADD COLUMN error_tags JSON NULL COMMENT '错因标签';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'story_history') THEN
    ALTER TABLE users ADD COLUMN story_history JSON NULL COMMENT '分支故事回看';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'custom_questions') THEN
    ALTER TABLE users ADD COLUMN custom_questions JSON NULL COMMENT '孩子自己出的题';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'hunts') THEN
    ALTER TABLE users ADD COLUMN hunts JSON NULL COMMENT '单词寻宝收集';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'daily_pass') THEN
    ALTER TABLE users ADD COLUMN daily_pass JSON NULL COMMENT '每日通关记录';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pets' AND COLUMN_NAME = 'skills') THEN
    ALTER TABLE pets ADD COLUMN skills JSON NULL COMMENT '由掌握度解锁的陪学技能';
  END IF;
END $$

DELIMITER ;

CALL add_innovation_columns();
DROP PROCEDURE IF EXISTS add_innovation_columns;
