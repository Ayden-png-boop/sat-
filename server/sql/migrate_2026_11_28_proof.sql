-- 掌握验证：点"认识"先进入待验证队列，答对验证题才真正掌握并发金币
ALTER TABLE users ADD COLUMN proof_queue JSON NULL COMMENT '待验证掌握的词 id' AFTER daily_pass;
