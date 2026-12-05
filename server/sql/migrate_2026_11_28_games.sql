-- 新增两个互动游戏的进度字段
ALTER TABLE users ADD COLUMN match_progress JSON NULL COMMENT '单词消消乐进度' AFTER proof_queue;
ALTER TABLE users ADD COLUMN defense_best JSON NULL COMMENT '单词守卫战最佳记录' AFTER match_progress;
