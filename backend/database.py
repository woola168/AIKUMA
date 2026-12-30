import sqlite3
import os
from contextlib import closing
from typing import List, Dict, Any, Optional

DB_PATH = os.getenv("DB_PATH", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "aikuma.db"))
db_dir = os.path.dirname(DB_PATH)
if db_dir:
    os.makedirs(db_dir, exist_ok=True)

def get_connection() -> sqlite3.Connection:
    """取得資料庫連線，啟用外鍵約束與字典 Row 格式"""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn

def init_db():
    """初始化資料庫表格與預設資料"""
    with closing(get_connection()) as conn, conn:
        conn.execute("BEGIN IMMEDIATE;")
        cursor = conn.cursor()

        cursor.execute("""
        CREATE TABLE IF NOT EXISTS event_groups (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL
        );
        """)
        
        # 建立事件分類表 (events)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            icon TEXT DEFAULT '📌',
            color TEXT DEFAULT '#8C6B53',
            sort_order INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            group_id INTEGER REFERENCES event_groups(id)
        );
        """)

        # 舊資料庫只需要新增可空白的群組欄位，原有分類和待辦維持原 ID。
        if "group_id" not in {column["name"] for column in conn.execute("PRAGMA table_info(events);")}:
            conn.execute("ALTER TABLE events ADD COLUMN group_id INTEGER REFERENCES event_groups(id);")
        
        # 建立待辦事項表 (todos)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS todos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            completed INTEGER DEFAULT 0,
            priority TEXT DEFAULT 'normal',
            due_date TEXT DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
        );
        """)

        cursor.execute("""
        CREATE TABLE IF NOT EXISTS travel_imports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source_id INTEGER NOT NULL UNIQUE,
            revision INTEGER NOT NULL,
            name TEXT NOT NULL,
            start_date TEXT NOT NULL,
            end_date TEXT NOT NULL,
            payload TEXT NOT NULL,
            CHECK (start_date <= end_date)
        );
        """)
        

def get_event_groups() -> List[Dict[str, Any]]:
    with closing(get_connection()) as conn:
        return [dict(row) for row in conn.execute("SELECT id, name FROM event_groups ORDER BY id;")]

def get_event_group(group_id: int) -> Optional[Dict[str, Any]]:
    with closing(get_connection()) as conn:
        row = conn.execute("SELECT id, name FROM event_groups WHERE id = ?;", (group_id,)).fetchone()
        return dict(row) if row else None

def create_event_group(name: str) -> Dict[str, Any]:
    with closing(get_connection()) as conn, conn:
        rows = conn.execute("INSERT INTO event_groups (name) VALUES (?) RETURNING id, name;", (name,)).fetchall()
        return dict(rows[0])

def rename_event_group(group_id: int, name: str) -> Optional[Dict[str, Any]]:
    with closing(get_connection()) as conn, conn:
        rows = conn.execute(
            "UPDATE event_groups SET name = ? WHERE id = ? RETURNING id, name;", (name, group_id)
        ).fetchall()
        return dict(rows[0]) if rows else None

# --- 事件 (Events) 資料庫操作 ---

def get_all_events() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        SELECT 
            e.id, e.name, e.icon, e.color, e.sort_order, e.created_at, e.group_id,
            COUNT(t.id) AS total_count,
            SUM(CASE WHEN t.completed = 0 THEN 1 ELSE 0 END) AS active_count,
            SUM(CASE WHEN t.completed = 1 THEN 1 ELSE 0 END) AS completed_count
        FROM events e
        LEFT JOIN todos t ON e.id = t.event_id
        GROUP BY e.id
        ORDER BY e.sort_order ASC, e.id ASC;
        """)
        rows = cursor.fetchall()
        return [dict(row) for row in rows]

def get_event_by_id(event_id: int) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM events WHERE id = ?;", (event_id,))
        row = cursor.fetchone()
        return dict(row) if row else None

def create_event(name: str, icon: str = '📌', color: str = '#8C6B53', group_id: Optional[int] = None) -> Dict[str, Any]:
    with closing(get_connection()) as conn, conn:
        rows = conn.execute(
            "INSERT INTO events (name, icon, color, group_id) VALUES (?, ?, ?, ?) RETURNING *;",
            (name.strip(), icon, color, group_id)
        ).fetchall()
        return dict(rows[0])

def update_event(
    event_id: int, name: Optional[str] = None, icon: Optional[str] = None, color: Optional[str] = None,
    *, group_id: Optional[int] = None, move_group: bool = False,
) -> Optional[Dict[str, Any]]:
    with closing(get_connection()) as conn, conn:
        rows = conn.execute("""
            UPDATE events SET name = COALESCE(?, name), icon = COALESCE(?, icon),
                color = COALESCE(?, color), group_id = CASE WHEN ? THEN ? ELSE group_id END
            WHERE id = ? RETURNING *;
        """, (name.strip() if name is not None else None, icon, color, move_group, group_id, event_id)).fetchall()
        return dict(rows[0]) if rows else None

def delete_event(event_id: int) -> bool:
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM events WHERE id = ?;", (event_id,))
        conn.commit()
        return cursor.rowcount > 0

# --- 待辦事項 (Todos) 資料庫操作 ---

def get_todos(event_id: Optional[int] = None, completed: Optional[bool] = None) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        cursor = conn.cursor()
        query = """
        SELECT t.*, e.name as event_name, e.color as event_color, e.icon as event_icon
        FROM todos t
        JOIN events e ON t.event_id = e.id
        WHERE 1=1
        """
        params = []
        if event_id is not None:
            query += " AND t.event_id = ?"
            params.append(event_id)
        if completed is not None:
            query += " AND t.completed = ?"
            params.append(1 if completed else 0)
        
        query += " ORDER BY t.completed ASC, t.created_at DESC;"
        cursor.execute(query, params)
        rows = cursor.fetchall()
        return [dict(row) for row in rows]

def get_todo_by_id(todo_id: int) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        SELECT t.*, e.name as event_name, e.color as event_color, e.icon as event_icon
        FROM todos t
        JOIN events e ON t.event_id = e.id
        WHERE t.id = ?;
        """, (todo_id,))
        row = cursor.fetchone()
        return dict(row) if row else None

def create_todo(event_id: int, title: str, priority: str = 'normal', due_date: Optional[str] = None) -> Dict[str, Any]:
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO todos (event_id, title, priority, due_date) VALUES (?, ?, ?, ?);",
            (event_id, title.strip(), priority, due_date)
        )
        conn.commit()
        return get_todo_by_id(cursor.lastrowid)

def update_todo(todo_id: int, title: Optional[str] = None, completed: Optional[bool] = None, event_id: Optional[int] = None, priority: Optional[str] = None, due_date: Optional[str] = None) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        cursor = conn.cursor()
        fields = ["updated_at = CURRENT_TIMESTAMP"]
        params = []
        if title is not None:
            fields.append("title = ?")
            params.append(title.strip())
        if completed is not None:
            fields.append("completed = ?")
            params.append(1 if completed else 0)
        if event_id is not None:
            fields.append("event_id = ?")
            params.append(event_id)
        if priority is not None:
            fields.append("priority = ?")
            params.append(priority)
        if due_date is not None:
            fields.append("due_date = ?")
            params.append(due_date)
            
        params.append(todo_id)
        cursor.execute(f"UPDATE todos SET {', '.join(fields)} WHERE id = ?;", params)
        conn.commit()
        return get_todo_by_id(todo_id)

def toggle_todo_completed(todo_id: int) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        UPDATE todos 
        SET completed = CASE WHEN completed = 1 THEN 0 ELSE 1 END,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?;
        """, (todo_id,))
        conn.commit()
        return get_todo_by_id(todo_id)

def delete_todo(todo_id: int) -> bool:
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM todos WHERE id = ?;", (todo_id,))
        conn.commit()
        return cursor.rowcount > 0
