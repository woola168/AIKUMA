from fastapi.testclient import TestClient
from backend.app import app
from backend.database import init_db

def test_full_workflow():
    init_db()
    client = TestClient(app)

    # 1. 測試 GET / (首頁)
    res = client.get("/")
    assert res.status_code == 200
    assert "AI 振源幫幫我" in res.text

    # 2. 測試 GET /api/events (初始預設為 0 個事件)
    res = client.get("/api/events")
    assert res.status_code == 200
    events = res.json()
    assert len(events) == 0

    # 3. 測試 POST /api/events (新增事件分類)
    res = client.post("/api/events", json={"name": "振源的秘密企劃", "icon": "🚀"})
    assert res.status_code == 201
    new_event = res.json()
    event_id = new_event["id"]
    assert new_event["name"] == "振源的秘密企劃"
    assert new_event["icon"] == "🚀"

    # 4. 測試 PUT /api/events/{id} (更名事件分類)
    res = client.put(f"/api/events/{event_id}", json={"name": "振源的超級企劃", "icon": "🌟"})
    assert res.status_code == 200
    updated_event = res.json()
    assert updated_event["name"] == "振源的超級企劃"
    assert updated_event["icon"] == "🌟"

    # 5. 測試 POST /api/todos (新增待辦事項)
    res = client.post("/api/todos", json={"event_id": event_id, "title": "給小熊 Kuma 準備蜂蜜甜甜圈"})
    assert res.status_code == 201
    new_todo = res.json()
    todo_id = new_todo["id"]
    assert new_todo["title"] == "給小熊 Kuma 準備蜂蜜甜甜圈"
    assert new_todo["completed"] == 0

    # 6. 測試 PUT /api/todos/{id} (更名待辦事項)
    res = client.put(f"/api/todos/{todo_id}", json={"title": "給小熊 Kuma 準備草莓大福"})
    assert res.status_code == 200
    assert res.json()["title"] == "給小熊 Kuma 準備草莓大福"

    # 7. 測試 POST /api/todos/{id}/toggle (完成切換)
    res = client.post(f"/api/todos/{todo_id}/toggle")
    assert res.status_code == 200
    assert res.json()["completed"] == 1

    # 8. 測試 DELETE /api/todos/{id} (刪除待辦事項)
    res = client.delete(f"/api/todos/{todo_id}")
    assert res.status_code == 200
    assert res.json()["success"] is True

    # 9. 測試 DELETE /api/events/{id} (刪除事件分類)
    res = client.delete(f"/api/events/{event_id}")
    assert res.status_code == 200
    assert res.json()["success"] is True

    print("All tests passed successfully!")

if __name__ == "__main__":
    test_full_workflow()
