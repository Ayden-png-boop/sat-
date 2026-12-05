-- 排行榜功能：用户退出展示开关（默认 0 = 参与排行）
-- 执行：mysql -u <user> -p <db> < migrate_2026_11_29_leaderboard.sql
-- 若重复报 "Duplicate column name"，说明已执行过，可忽略。

ALTER TABLE users
  ADD COLUMN leaderboard_opt_out TINYINT(1) NOT NULL DEFAULT 0
  COMMENT '是否退出排行榜展示';
