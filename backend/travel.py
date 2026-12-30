import json
import re
from contextlib import closing
from datetime import date, timedelta
from sqlite3 import Row
from typing import Annotated, Self
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError, model_validator
from starlette.concurrency import run_in_threadpool

from backend.database import get_connection

router = APIRouter(prefix="/api/trips", tags=["旅行"])
MAX_IMPORT_BYTES = 5 * 1024 * 1024
ExportNumber = Annotated[int, Field(strict=True, ge=0, le=9223372036854775807)]
NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
DayIndex = Annotated[str, StringConstraints(pattern=r"^(0|[1-9][0-9]{0,6})$")]
TIME_OF_DAY = r"(?:[01]?[0-9]|2[0-3]):[0-5][0-9]|24:00"
ITINERARY_TIME = re.compile(rf"(?:{TIME_OF_DAY})(?:\s*[-–—~～〜至]\s*(?:{TIME_OF_DAY}))?")


class ExportModel(BaseModel):
    model_config = ConfigDict(extra="allow")


class PlannerEntry(ExportModel):
    id: NonBlank
    time: str = ""


class CardFields(ExportModel):
    title: str | None = None
    desc: str | None = None
    link: str | None = None
    type: str | None = None
    price: str | None = None


class CustomCard(CardFields):
    id: NonBlank
    title: NonBlank


class FlightLeg(ExportModel):
    date: str | None = None
    airline: str | None = None
    ticketPrice: str | None = None
    depTime: str | None = None
    depAirport: str | None = None
    arrTime: str | None = None
    arrAirport: str | None = None
    flightNo: str | None = None
    baggage: str | None = None
    seat: str | None = None
    baggageList: list[str] | None = None
    seatList: list[str] | None = None


class Flight(ExportModel):
    bookingNo: str | None = None
    ticketTotal: str | None = None
    passengerCount: int | None = None
    outbound: FlightLeg | None = None
    inbound: FlightLeg | None = None


class Hotel(ExportModel):
    name: str | None = None
    station: str | None = None
    checkIn: str | None = None
    checkOut: str | None = None
    address: str | None = None
    phone: str | None = None
    mapsUrl: str | None = None
    officialUrl: str | None = None
    bookingNo: str | None = None
    price: str | None = None
    note: str | None = None


class TravelInfo(ExportModel):
    sharedMapUrl: str | None = None
    flight: Flight | None = None
    hotel: Hotel | None = None


class ExportData(ExportModel):
    plannerState: dict[DayIndex, list[PlannerEntry]]
    dayTitles: list[str] = Field(default_factory=list)
    customCards: list[CustomCard] = Field(default_factory=list)
    cardOverrides: dict[str, CardFields] = Field(default_factory=dict)
    hiddenCardIds: list[str] = Field(default_factory=list)
    travelInfo: TravelInfo | None = None


class TripExport(ExportModel):
    id: ExportNumber
    rev: ExportNumber
    title: NonBlank
    st_date: date
    end_date: date
    data: ExportData

    @model_validator(mode="after")
    def validate_itinerary(self) -> Self:
        days = (self.end_date - self.st_date).days + 1
        if days < 1:
            raise ValueError("結束日期不能早於開始日期")
        if len(self.data.dayTitles) > days or any(int(index) >= days for index in self.data.plannerState):
            raise ValueError("匯出檔內的行程超出旅程日期範圍")
        ids = [card.id for card in self.data.customCards]
        if len(ids) != len(set(ids)):
            raise ValueError("匯出檔內有重複的卡片 ID")
        return self


class ItineraryItem(BaseModel):
    time: str | None
    place: str | None
    transport: str | None
    description: str | None
    link: str | None


class ItineraryDay(BaseModel):
    date: date
    title: str | None
    items: list[ItineraryItem]


class TripItinerary(BaseModel):
    days: list[ItineraryDay]


def itinerary_text(value: object) -> str | None:
    return (value.strip() or None) if isinstance(value, str) else None


def itinerary_link(value: object) -> str | None:
    link = itinerary_text(value)
    if not link or any(character.isspace() or ord(character) < 32 for character in link):
        return None
    try:
        parsed = urlsplit(link)
        if parsed.scheme in ("http", "https") and parsed.hostname and parsed.username is None:
            return link
    except ValueError:
        pass
    return None


@router.get("")
def list_trips():
    with closing(get_connection()) as conn:
        rows = conn.execute("""
            SELECT id, name, start_date, end_date, revision
            FROM travel_imports ORDER BY start_date DESC, id DESC
        """)
        return [dict(row) for row in rows]


def load_trip(trip_id: int) -> Row:
    with closing(get_connection()) as conn:
        row = conn.execute("SELECT * FROM travel_imports WHERE id = ?", (trip_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "找不到這趟旅程")
    return row


@router.get("/{trip_id}")
def get_trip(trip_id: int):
    row = load_trip(trip_id)
    return {
        "id": row["id"],
        "name": row["name"],
        "start_date": row["start_date"],
        "end_date": row["end_date"],
        "revision": row["revision"],
        "data": json.loads(row["payload"])["data"],
    }


@router.get("/{trip_id}/itinerary", summary="取得手機版唯讀行程")
def get_trip_itinerary(trip_id: int) -> TripItinerary:
    row = load_trip(trip_id)
    data = json.loads(row["payload"])["data"]
    start = date.fromisoformat(row["start_date"])
    planner = data["plannerState"]
    titles = data.get("dayTitles", [])
    overrides = data.get("cardOverrides", {})
    cards = {card["id"]: card for card in data.get("customCards", [])}
    indices = sorted({int(key) for key in planner} | set(range(len(titles))))

    days = []
    for index in indices:
        items = []
        for entry in planner.get(str(index), []):
            card_id = entry["id"]
            card = cards.get(card_id, {}) | overrides.get(card_id, {})
            time = itinerary_text(entry.get("time"))
            items.append(ItineraryItem(
                time=time if time and ITINERARY_TIME.fullmatch(time) else None,
                place=itinerary_text(card.get("title")),
                transport=itinerary_text(entry.get("transport")) or itinerary_text(card.get("transport")),
                description=itinerary_text(card.get("desc")),
                link=itinerary_link(card.get("link")),
            ))
        days.append(ItineraryDay(
            date=start + timedelta(days=index),
            title=itinerary_text(titles[index]) if index < len(titles) else None,
            items=items,
        ))
    return TripItinerary(days=days)


def store_import(export: TripExport):
    try:
        payload = json.dumps(
            export.model_dump(mode="json", exclude_unset=True),
            ensure_ascii=False, sort_keys=True, allow_nan=False,
        )
    except ValueError:
        raise HTTPException(422, "匯出檔包含無效的 JSON 數值") from None
    with closing(get_connection()) as conn, conn:
        conn.execute("BEGIN IMMEDIATE")
        existing = conn.execute(
            "SELECT id, revision, payload FROM travel_imports WHERE source_id = ?", (export.id,)
        ).fetchone()
        if existing and export.rev < existing["revision"]:
            raise HTTPException(409, "這份匯出檔比已匯入的版本舊")
        if existing and payload == existing["payload"]:
            return {"id": existing["id"], "result": "unchanged"}
        values = (export.id, export.rev, export.title, export.st_date.isoformat(), export.end_date.isoformat(), payload)
        rows = conn.execute("""
            INSERT INTO travel_imports (source_id, revision, name, start_date, end_date, payload)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(source_id) DO UPDATE SET revision = excluded.revision,
                name = excluded.name, start_date = excluded.start_date,
                end_date = excluded.end_date, payload = excluded.payload
            RETURNING id
        """, values).fetchall()
        return {"id": rows[0]["id"], "result": "updated" if existing else "created"}


@router.post("/import")
async def import_trip(request: Request):
    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > MAX_IMPORT_BYTES:
            raise HTTPException(413, "JSON 檔案須在 5 MB 以內")
        content.extend(chunk)
    try:
        export = TripExport.model_validate_json(bytes(content).removeprefix(b"\xef\xbb\xbf"))
    except ValidationError as exc:
        error = exc.errors(include_input=False, include_context=False, include_url=False)[0]
        if error["type"] == "json_invalid":
            raise HTTPException(422, "無法讀取 JSON，請選擇原系統匯出的檔案") from None
        if error["type"] == "value_error":
            raise HTTPException(422, error["msg"].removeprefix("Value error, ")) from None
        field = ".".join(map(str, error["loc"]))
        raise HTTPException(422, f"旅程匯出檔格式不符（{field}）") from None
    return await run_in_threadpool(store_import, export)
