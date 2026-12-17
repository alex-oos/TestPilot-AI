-- Only assign legacy tasks with explicit, valid project metadata.
UPDATE tasks SET project_id = (
    SELECT p.id FROM task_details d
    JOIN projects p ON p.id = json_extract(CASE WHEN json_valid(d.data_json) THEN d.data_json END, '$.project_id')
    WHERE d.task_id = tasks.id AND d.phase_key = 'upload'
    ORDER BY d.id DESC LIMIT 1
) WHERE project_id IS NULL;
CREATE INDEX IF NOT EXISTS ix_tasks_project_updated ON tasks(project_id, updated_at);
CREATE INDEX IF NOT EXISTS ix_defects_execution_result ON defects(execution_result_id);
