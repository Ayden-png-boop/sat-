-- AYDEN AI PlayWorld 数据库结构（MySQL 8）
-- 执行方式：mysql -u root -p < sql/schema.sql   或   npm run initdb

CREATE DATABASE IF NOT EXISTS ayden_playworld
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ayden_playworld;

-- 用户表：支持账号密码登录与微信小程序登录（openid）
CREATE TABLE IF NOT EXISTS users (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username           VARCHAR(64)  NULL COMMENT '账号密码登录用用户名',
  password_hash      VARCHAR(255) NULL COMMENT 'scrypt 哈希，格式 scrypt$salt$hash',
  openid             VARCHAR(64)  NULL COMMENT '微信小程序 openid',
  unionid            VARCHAR(64)  NULL,
  nickname           VARCHAR(64)  NOT NULL DEFAULT '学习者',
  avatar             VARCHAR(255) NULL,
  role               VARCHAR(16)  NOT NULL DEFAULT 'user' COMMENT 'user | admin',
  last_login_at      DATETIME     NULL COMMENT '最后一次登录时间（数据看板用）',
  login_count        INT          NOT NULL DEFAULT 0 COMMENT '累计登录次数（数据看板用）',
  coins              INT          NOT NULL DEFAULT 100,
  daily_goal         INT          NOT NULL DEFAULT 20,
  daily_time_goal    INT          NOT NULL DEFAULT 0 COMMENT '每日学习时长目标（分钟）',
  today_study_minutes INT         NOT NULL DEFAULT 0,
  last_study_date    DATE         NULL,
  selected_bank      VARCHAR(32)  NULL,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_username (username),
  UNIQUE KEY uk_openid (openid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 词库：来自前端 data.ts 的 satWords
CREATE TABLE IF NOT EXISTS words (
  id              INT UNSIGNED NOT NULL,
  word            VARCHAR(64)  NOT NULL,
  phonetic        VARCHAR(64)  NOT NULL DEFAULT '',
  meaning         VARCHAR(255) NOT NULL DEFAULT '',
  example         TEXT         NULL,
  example_meaning TEXT         NULL,
  PRIMARY KEY (id),
  KEY idx_word (word)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 题库归属：一个词可属于多个题库（basic/core/polysemy/academic/challenge/past）
CREATE TABLE IF NOT EXISTS word_banks (
  bank_id    VARCHAR(32)  NOT NULL,
  word_id    INT UNSIGNED NOT NULL,
  sort_order INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (bank_id, word_id),
  KEY idx_word (word_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 历年真题：来自前端 pastPapers.ts
CREATE TABLE IF NOT EXISTS past_papers (
  id           INT UNSIGNED NOT NULL,
  word_id      INT UNSIGNED NOT NULL,
  word         VARCHAR(64)  NOT NULL,
  type         VARCHAR(32)  NOT NULL COMMENT 'vocab-in-context | synonym | sentence-completion',
  passage      TEXT         NOT NULL,
  passage_zh   TEXT         NOT NULL,
  options      JSON         NOT NULL,
  answer_index TINYINT UNSIGNED NOT NULL,
  explanation  TEXT         NOT NULL,
  source       VARCHAR(64)  NOT NULL COMMENT '如 2003.10 亚太卷',
  year         SMALLINT UNSIGNED NOT NULL,
  region       VARCHAR(16)  NOT NULL COMMENT '亚太 | 北美 | 官方 | 可汗',
  PRIMARY KEY (id),
  KEY idx_year (year),
  KEY idx_word (word_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_learned_words (
  user_id    BIGINT UNSIGNED NOT NULL,
  word_id    INT UNSIGNED    NOT NULL,
  learned_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, word_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_wrong_words (
  user_id       BIGINT UNSIGNED NOT NULL,
  word_id       INT UNSIGNED    NOT NULL,
  wrong_count   INT             NOT NULL DEFAULT 1,
  last_wrong_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, word_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_daily_words (
  user_id   BIGINT UNSIGNED NOT NULL,
  word_id   INT UNSIGNED    NOT NULL,
  stat_date DATE            NOT NULL,
  PRIMARY KEY (user_id, word_id, stat_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS daily_stats (
  user_id       BIGINT UNSIGNED NOT NULL,
  stat_date     DATE            NOT NULL,
  words_learned INT             NOT NULL DEFAULT 0,
  quiz_correct  INT             NOT NULL DEFAULT 0,
  quiz_total    INT             NOT NULL DEFAULT 0,
  coins_earned  INT             NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, stat_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS pets (
  user_id          BIGINT UNSIGNED NOT NULL,
  type             VARCHAR(32) NOT NULL,
  name             VARCHAR(32) NOT NULL,
  level            INT NOT NULL DEFAULT 1,
  exp              INT NOT NULL DEFAULT 0,
  hunger           INT NOT NULL DEFAULT 80,
  thirst           INT NOT NULL DEFAULT 80,
  happiness        INT NOT NULL DEFAULT 80,
  affection        INT NOT NULL DEFAULT 0,
  health           INT NOT NULL DEFAULT 100,
  last_fed         DATETIME NULL,
  last_drank       DATETIME NULL,
  last_online      DATETIME NULL,
  last_interacted  DATETIME NULL,
  decorations      JSON     NULL,
  home             VARCHAR(32) NULL,
  environment      VARCHAR(32) NULL,
  consecutive_days INT NOT NULL DEFAULT 0,
  status           VARCHAR(16) NOT NULL DEFAULT 'healthy',
  PRIMARY KEY (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS quiz_records (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      BIGINT UNSIGNED NOT NULL,
  mode         VARCHAR(16) NOT NULL DEFAULT 'mixed',
  correct      INT NOT NULL,
  total        INT NOT NULL,
  coins_earned INT NOT NULL DEFAULT 0,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_user_time (user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_results (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      BIGINT UNSIGNED NOT NULL,
  correct      INT NOT NULL,
  total        INT NOT NULL,
  passed       TINYINT(1) NOT NULL DEFAULT 0,
  coins_earned INT NOT NULL DEFAULT 0,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_user_time (user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
