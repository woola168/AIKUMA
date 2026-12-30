from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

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


def test_mobile_itinerary_does_not_return_booking_data():
    export = {
        "id": 29,
        "rev": 1,
        "title": "東京旅行",
        "st_date": "2027-03-06",
        "end_date": "2027-03-08",
        "data": {
            "dayTitles": ["抵達", "休息"],
            "plannerState": {
                "2": [{"id": "missing-card", "time": "待定"}],
                "0": [
                    {"id": "shrine", "time": "09:00-10:30", "transport": "地鐵銀座線"},
                    {"id": "park", "time": "12:00", "private_note": "PRIVATE"},
                ],
            },
            "customCards": [
                {"id": "shrine", "title": "淺草寺", "link": "https://example.test/shrine", "desc": "參觀主要殿堂"},
                {"id": "park", "title": "公園", "transport": "步行", "price": "PRIVATE", "link": "ftp://example.test"},
            ],
            "cardOverrides": {"park": {"title": "上野公園", "desc": "從車站步行", "private_note": "PRIVATE"}},
            "travelInfo": {
                "sharedMapUrl": "https://example.test/private",
                "flight": {"bookingNo": "PRIVATE", "outbound": {"seatList": ["PRIVATE"]}},
                "hotel": {"bookingNo": "PRIVATE", "phone": "PRIVATE"},
            },
        },
    }
    with TemporaryDirectory() as directory:
        with patch("backend.database.DB_PATH", str(Path(directory) / "mobile.db")), TestClient(app) as client:
            imported = client.post("/api/trips/import", json=export)
            assert imported.status_code == 200
            trip_path = f"/api/trips/{imported.json()['id']}"
            response = client.get(f"{trip_path}/itinerary")
            assert response.status_code == 200
            assert response.json() == {
                "days": [
                    {
                        "date": "2027-03-06",
                        "title": "抵達",
                        "items": [
                            {
                                "time": "09:00-10:30", "place": "淺草寺", "transport": "地鐵銀座線",
                                "description": "參觀主要殿堂", "link": "https://example.test/shrine",
                            },
                            {
                                "time": "12:00", "place": "上野公園", "transport": "步行",
                                "description": "從車站步行", "link": None,
                            },
                        ],
                    },
                    {"date": "2027-03-07", "title": "休息", "items": []},
                    {
                        "date": "2027-03-08",
                        "title": None,
                        "items": [{
                            "time": None, "place": None, "transport": None, "description": None, "link": None,
                        }],
                    },
                ],
            }
            assert client.get(trip_path).json()["data"]["travelInfo"]["flight"]["bookingNo"] == "PRIVATE"
            assert client.get("/api/trips/999/itinerary").status_code == 404
            assert client.post(f"{trip_path}/itinerary", json={}).status_code == 405


if __name__ == "__main__":
    test_full_workflow()
    test_mobile_itinerary_does_not_return_booking_data()
