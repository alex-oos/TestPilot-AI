CREATE TABLE IF NOT EXISTS project_stars (
 user_id INTEGER NOT NULL, project_id INTEGER NOT NULL, PRIMARY KEY(user_id,project_id)
);
CREATE TABLE IF NOT EXISTS project_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER, actor TEXT NOT NULL,
 kind TEXT NOT NULL, subject TEXT NOT NULL, target INTEGER, detail TEXT NOT NULL,
 created_at TEXT NOT NULL, attachment BLOB
);
CREATE INDEX IF NOT EXISTS project_events_lookup ON project_events(project_id,subject,target,id);
CREATE TABLE IF NOT EXISTS password_resets (user_id INTEGER PRIMARY KEY);
