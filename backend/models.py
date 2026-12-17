from typing import Annotated, Optional
from pydantic import BaseModel, Field, StringConstraints

class EventGroupName(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]

# --- 事件模型 (Event Models) ---

class EventCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="事件分類名稱")
    icon: Optional[str] = Field("📌", max_length=10, description="分類圖示 Emoji")
    color: Optional[str] = Field("#8C6B53", max_length=20, description="代表色代碼")
    group_id: Optional[int] = Field(None, gt=0)

class EventUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    icon: Optional[str] = Field(None, max_length=10)
    color: Optional[str] = Field(None, max_length=20)
    group_id: Optional[int] = Field(None, gt=0)

# --- 待辦事項模型 (Todo Models) ---

class TodoCreate(BaseModel):
    event_id: int = Field(..., description="所屬事件分類 ID")
    title: str = Field(..., min_length=1, max_length=500, description="待辦事項內容")
    priority: Optional[str] = Field("normal", description="優先程度: low, normal, high")
    due_date: Optional[str] = Field(None, description="到期日 (YYYY-MM-DD)")

class TodoUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    completed: Optional[bool] = None
    event_id: Optional[int] = None
    priority: Optional[str] = None
    due_date: Optional[str] = None
