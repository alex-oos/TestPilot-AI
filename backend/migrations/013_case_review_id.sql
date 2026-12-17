-- 检查条件: table=test_cases column_missing=review_id
ALTER TABLE test_cases ADD COLUMN review_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_task_review ON test_cases(task_id, review_id);
