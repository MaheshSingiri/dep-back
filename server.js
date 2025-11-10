import express from "express";
import cors from "cors";
import path from "path";
import Database from "better-sqlite3";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());
app.use(cors());

const dbPath = path.join(__dirname, "task_tracker.db");
const db = new Database(dbPath);

db.prepare(`CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  priority TEXT CHECK(priority IN ('Low','Medium','High')) NOT NULL DEFAULT 'Medium',
  due_date TEXT NOT NULL,
  status TEXT CHECK(status IN ('Open','In Progress','Done')) NOT NULL DEFAULT 'Open',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);`).run();

app.get("/tasks", (req, res) => {
  const { status, priority } = req.query;
  let query = "SELECT * FROM tasks WHERE 1=1";
  const params = [];
  if (status) { query += " AND status=?"; params.push(status); }
  if (priority) { query += " AND priority=?"; params.push(priority); }
  query += " ORDER BY due_date ASC";
  const tasks = db.prepare(query).all(...params);
  res.json(tasks);
});

app.post("/tasks", (req, res) => {
  const { title, description, priority, due_date, status } = req.body;
  if (!title || !priority || !due_date)
    return res.status(400).json({ error: "Missing required fields" });
  const stmt = db.prepare(`INSERT INTO tasks (title, description, priority, due_date, status) VALUES (?, ?, ?, ?, ?)`);
  const result = stmt.run(title, description || "", priority, due_date, status || "Open");
  const task = db.prepare("SELECT * FROM tasks WHERE id=?").get(result.lastInsertRowid);
  res.status(201).json(task);
});

app.patch("/tasks/:id", (req, res) => {
  const { id } = req.params;
  const { status, priority } = req.body;
  let query = "UPDATE tasks SET";
  const params = [];
  if (status) { query += " status=?"; params.push(status); }
  if (priority) { if (status) query += ","; query += " priority=?"; params.push(priority); }
  query += " WHERE id=?"; params.push(id);
  const result = db.prepare(query).run(...params);
  if (!result.changes) return res.status(404).json({ error: "Task not found" });
  const updated = db.prepare("SELECT * FROM tasks WHERE id=?").get(id);
  res.json(updated);
});

app.get("/insights", (req, res) => {
  const totalOpen = db.prepare("SELECT COUNT(*) AS c FROM tasks WHERE status='Open'").get().c;
  const dueSoon = db.prepare("SELECT COUNT(*) AS c FROM tasks WHERE julianday(due_date)-julianday('now')<=3").get().c;
  const priorityCounts = db.prepare("SELECT priority, COUNT(*) AS c FROM tasks GROUP BY priority").all();
  let dominant = "Medium";
  if (priorityCounts.length)
    dominant = priorityCounts.reduce((a, b) => a.c > b.c ? a : b).priority;
  const summary = `You have ${totalOpen} open tasks; ${dueSoon} due soon; mostly ${dominant} priority.`;
  res.json({ summary, totalOpen, dueSoon, priorityCounts });
});

app.get("/health", (req, res) => res.json({ ok: true }));

const PORT = 3000;
app.listen(PORT, () => console.log(`✅ Backend running on http://localhost:${PORT}`));
