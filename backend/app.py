import os
from contextlib import asynccontextmanager
from typing import Optional, List
from fastapi import FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from backend.database import (
    init_db,
    get_event_groups,
    get_event_group,
    create_event_group,
    rename_event_group,
    get_all_events,
    get_event_by_id,
    create_event,
    update_event,
    delete_event,
    get_todos,
    get_todo_by_id,
    create_todo,
    update_todo,
    toggle_todo_completed,
    delete_todo
)
from backend.models import EventCreate, EventGroupName, EventUpdate, TodoCreate, TodoUpdate
from backend.travel import router as travel_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    # 應用程式啟動時初始化資料庫
    init_db()
    yield

app = FastAPI(
    title="AI 振源幫幫我 - 熊熊待辦事項 API",
    description="讓 AI 振源與可愛熊熊陪伴你打理一切大小事的待辦清單服務",
    version="1.0.0",
    lifespan=lifespan
)

# 允許跨域請求
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

FRONTEND_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend")

app.include_router(travel_router)

# ==================== 事件 (Events) API ====================

@app.get("/api/event-groups", summary="取得事件群組")
def list_event_groups():
    return get_event_groups()

@app.post("/api/event-groups", status_code=status.HTTP_201_CREATED, summary="新增事件群組")
def add_event_group(payload: EventGroupName):
    return create_event_group(payload.name)

@app.put("/api/event-groups/{group_id}", summary="更名事件群組")
def edit_event_group(group_id: int, payload: EventGroupName):
    group = rename_event_group(group_id, payload.name)
    if group is None:
        raise HTTPException(status_code=404, detail="找不到指定的群組")
    return group

def validate_event_group(group_id: Optional[int]):
    if group_id is not None and get_event_group(group_id) is None:
        raise HTTPException(status_code=400, detail="找不到指定的群組")

@app.get("/api/events", summary="獲取所有事件分類與統計")
def list_events():
    return get_all_events()

@app.post("/api/events", status_code=status.HTTP_201_CREATED, summary="新增事件分類")
def add_event(payload: EventCreate):
    validate_event_group(payload.group_id)
    event = create_event(
        name=payload.name, icon=payload.icon or "📌", color=payload.color or "#8C6B53", group_id=payload.group_id
    )
    return event

@app.put("/api/events/{event_id}", summary="更名或修改事件分類")
def edit_event(event_id: int, payload: EventUpdate):
    validate_event_group(payload.group_id)
    updated = update_event(
        event_id=event_id, name=payload.name, icon=payload.icon, color=payload.color,
        group_id=payload.group_id, move_group="group_id" in payload.model_fields_set,
    )
    if updated is None:
        raise HTTPException(status_code=404, detail="找不到指定的事件分類")
    return updated

@app.delete("/api/events/{event_id}", summary="刪除事件分類")
def remove_event(event_id: int):
    existing = get_event_by_id(event_id)
    if not existing:
        raise HTTPException(status_code=404, detail="找不到指定的事件分類")
    success = delete_event(event_id)
    return {"success": success, "message": "事件已成功刪除"}

# ==================== 待辦事項 (Todos) API ====================

@app.get("/api/todos", summary="獲取待辦事項列表")
def list_todos(
    event_id: Optional[int] = Query(None, description="依事件分類篩選"),
    completed: Optional[bool] = Query(None, description="依完成狀態篩選")
):
    return get_todos(event_id=event_id, completed=completed)

@app.post("/api/todos", status_code=status.HTTP_201_CREATED, summary="新增待辦事項")
def add_todo(payload: TodoCreate):
    event = get_event_by_id(payload.event_id)
    if not event:
        raise HTTPException(status_code=400, detail="所指定的事件分類不存在")
    todo = create_todo(
        event_id=payload.event_id,
        title=payload.title,
        priority=payload.priority or "normal",
        due_date=payload.due_date
    )
    return todo

@app.put("/api/todos/{todo_id}", summary="更名或修改待辦事項")
def edit_todo(todo_id: int, payload: TodoUpdate):
    existing = get_todo_by_id(todo_id)
    if not existing:
        raise HTTPException(status_code=404, detail="找不到指定的待辦事項")
    
    if payload.event_id is not None:
        event = get_event_by_id(payload.event_id)
        if not event:
            raise HTTPException(status_code=400, detail="欲移動到的事件分類不存在")
            
    updated = update_todo(
        todo_id=todo_id,
        title=payload.title,
        completed=payload.completed,
        event_id=payload.event_id,
        priority=payload.priority,
        due_date=payload.due_date
    )
    return updated

@app.post("/api/todos/{todo_id}/toggle", summary="快速切換完成狀態")
def toggle_todo(todo_id: int):
    existing = get_todo_by_id(todo_id)
    if not existing:
        raise HTTPException(status_code=404, detail="找不到指定的待辦事項")
    updated = toggle_todo_completed(todo_id)
    return updated

@app.delete("/api/todos/{todo_id}", summary="刪除待辦事項")
def remove_todo(todo_id: int):
    existing = get_todo_by_id(todo_id)
    if not existing:
        raise HTTPException(status_code=404, detail="找不到指定的待辦事項")
    success = delete_todo(todo_id)
    return {"success": success, "message": "待辦事項已成功刪除"}

# ==================== 前端靜態資源交付 ====================

if os.path.exists(FRONTEND_DIR):
    # 同時支援 /static 與根路徑靜態存取
    app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
