from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import logging
import uuid
import jwt
import httpx
from datetime import datetime, timezone, timedelta
from typing import List, Optional

from fastapi import FastAPI, APIRouter, HTTPException, Depends, Header
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field


# MongoDB
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

# JWT config
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGO = "HS256"
JWT_EXP_DAYS = 30

# Dummy OTP code for MVP (swap with Twilio later)
DUMMY_OTP = "123456"

app = FastAPI()
api_router = APIRouter(prefix="/api")


# ---------- Models ----------
class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    phone: str
    name: Optional[str] = None
    car_model: Optional[str] = None
    car_plate: Optional[str] = None
    profile_completed: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class SendOtpReq(BaseModel):
    phone: str


class VerifyOtpReq(BaseModel):
    phone: str
    otp: str


class ProfileUpdateReq(BaseModel):
    name: str
    car_model: str
    car_plate: str


class Ride(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    driver_id: str
    driver_name: str
    driver_phone: str
    car_type: str = ""
    from_address: str
    to_address: str
    depart_at: str  # free text date/time
    seats: int = 1
    price: float
    net_price: float = 0.0
    notes: Optional[str] = ""
    bookings: List[str] = Field(default_factory=list)  # user ids
    taken_by_id: Optional[str] = None
    taken_by_name: Optional[str] = None
    taken_by_phone: Optional[str] = None
    taken_at: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class RideCreateReq(BaseModel):
    car_type: Optional[str] = ""
    from_address: str
    to_address: str
    depart_at: str
    seats: int = 1
    price: float
    net_price: float = 0.0
    notes: Optional[str] = ""


class ChatMessage(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    user_name: str
    text: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ChatSendReq(BaseModel):
    text: str


# ---------- Private chat models ----------
class Conversation(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    participants: List[str]  # 2 user ids
    last_message: str = ""
    last_message_type: str = "text"  # text|image|voice
    last_message_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    last_sender_id: str = ""
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class PrivateMessage(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    conversation_id: str
    sender_id: str
    type: str = "text"  # text|image|voice
    content: str = ""  # text content, or short label
    media_base64: Optional[str] = None  # for image/voice
    duration_ms: Optional[int] = None  # for voice
    read_by: List[str] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class StartConversationReq(BaseModel):
    other_user_id: str


class PrivateMessageSendReq(BaseModel):
    type: str = "text"
    content: str = ""
    media_base64: Optional[str] = None
    duration_ms: Optional[int] = None


# ---------- Helpers ----------
def create_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=JWT_EXP_DAYS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


async def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = authorization[7:]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
        user_id = payload.get("sub")
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


def clean_ride(ride: dict) -> dict:
    ride.pop("_id", None)
    if isinstance(ride.get("created_at"), datetime):
        ride["created_at"] = ride["created_at"].isoformat()
    return ride


def clean_msg(m: dict) -> dict:
    m.pop("_id", None)
    if isinstance(m.get("created_at"), datetime):
        m["created_at"] = m["created_at"].isoformat()
    return m


def clean_user(u: dict) -> dict:
    u.pop("_id", None)
    u.pop("push_token", None)
    if isinstance(u.get("created_at"), datetime):
        u["created_at"] = u["created_at"].isoformat()
    return u


# ---------- Push notifications (Expo) ----------
EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"


async def send_push(token: Optional[str], title: str, body: str, data: Optional[dict] = None):
    """Fire-and-forget Expo push. Swallows errors."""
    if not token or not token.startswith(("ExponentPushToken[", "ExpoPushToken[")):
        return
    try:
        async with httpx.AsyncClient(timeout=5.0) as c:
            await c.post(
                EXPO_PUSH_URL,
                headers={"Content-Type": "application/json", "Accept": "application/json"},
                json={
                    "to": token,
                    "title": title,
                    "body": body,
                    "sound": "default",
                    "data": data or {},
                },
            )
    except Exception as e:
        logging.warning(f"push failed: {e}")


async def push_to_user(user_id: str, title: str, body: str, data: Optional[dict] = None):
    u = await db.users.find_one({"id": user_id}, {"push_token": 1})
    if u and u.get("push_token"):
        await send_push(u["push_token"], title, body, data)


class PushRegisterReq(BaseModel):
    token: str


# ---------- Auth ----------
@api_router.post("/auth/send-otp")
async def send_otp(req: SendOtpReq):
    phone = req.phone.strip()
    if len(phone) < 6:
        raise HTTPException(status_code=400, detail="رقم الجوال غير صحيح")
    # In real impl, send SMS via Twilio. For MVP, always 123456.
    await db.otps.update_one(
        {"phone": phone},
        {
            "$set": {
                "phone": phone,
                "otp": DUMMY_OTP,
                "created_at": datetime.now(timezone.utc),
            }
        },
        upsert=True,
    )
    logging.info(f"[DUMMY OTP] phone={phone} otp={DUMMY_OTP}")
    return {"ok": True, "message": "تم إرسال رمز التحقق", "dev_otp": DUMMY_OTP}


@api_router.post("/auth/verify-otp")
async def verify_otp(req: VerifyOtpReq):
    phone = req.phone.strip()
    if req.otp != DUMMY_OTP:
        raise HTTPException(status_code=400, detail="رمز التحقق غير صحيح")
    record = await db.otps.find_one({"phone": phone})
    if not record:
        raise HTTPException(status_code=400, detail="لم يتم طلب رمز لهذا الرقم")

    existing = await db.users.find_one({"phone": phone}, {"_id": 0})
    if existing:
        user = existing
    else:
        user_obj = User(phone=phone)
        user_doc = user_obj.model_dump()
        user_doc_for_db = dict(user_doc)
        await db.users.insert_one(user_doc_for_db)
        user = user_doc

    await db.otps.delete_one({"phone": phone})
    token = create_token(user["id"])
    return {"token": token, "user": clean_user(dict(user))}


@api_router.get("/auth/me")
async def me(current=Depends(get_current_user)):
    return clean_user(dict(current))


@api_router.put("/auth/profile")
async def update_profile(req: ProfileUpdateReq, current=Depends(get_current_user)):
    await db.users.update_one(
        {"id": current["id"]},
        {
            "$set": {
                "name": req.name.strip(),
                "car_model": req.car_model.strip(),
                "car_plate": req.car_plate.strip(),
                "profile_completed": True,
            }
        },
    )
    updated = await db.users.find_one({"id": current["id"]}, {"_id": 0})
    return clean_user(dict(updated))


@api_router.post("/notifications/register")
async def register_push_token(req: PushRegisterReq, current=Depends(get_current_user)):
    await db.users.update_one(
        {"id": current["id"]},
        {"$set": {"push_token": req.token.strip()}},
    )
    return {"ok": True}


# ---------- Rides ----------
@api_router.get("/rides")
async def list_rides(current=Depends(get_current_user)):
    rides = await db.rides.find({}, {"_id": 0}).sort("created_at", -1).limit(100).to_list(100)
    return [clean_ride(dict(r)) for r in rides]


@api_router.post("/rides")
async def create_ride(req: RideCreateReq, current=Depends(get_current_user)):
    if not current.get("profile_completed"):
        raise HTTPException(status_code=400, detail="يرجى إكمال الملف الشخصي أولاً")
    ride = Ride(
        driver_id=current["id"],
        driver_name=current.get("name") or "سائق",
        driver_phone=current["phone"],
        car_type=(req.car_type or current.get("car_model") or "").strip(),
        from_address=req.from_address,
        to_address=req.to_address,
        depart_at=req.depart_at,
        seats=req.seats,
        price=req.price,
        net_price=req.net_price or 0.0,
        notes=req.notes or "",
    )
    doc = ride.model_dump()
    await db.rides.insert_one(dict(doc))
    return clean_ride(dict(doc))


@api_router.get("/rides/my")
async def my_rides(current=Depends(get_current_user)):
    rides = await db.rides.find(
        {"driver_id": current["id"]}, {"_id": 0}
    ).sort("created_at", -1).limit(100).to_list(100)
    return [clean_ride(dict(r)) for r in rides]


@api_router.get("/rides/booked")
async def booked_rides(current=Depends(get_current_user)):
    rides = await db.rides.find(
        {"bookings": current["id"]}, {"_id": 0}
    ).sort("created_at", -1).limit(100).to_list(100)
    return [clean_ride(dict(r)) for r in rides]


@api_router.post("/rides/{ride_id}/book")
async def book_ride(ride_id: str, current=Depends(get_current_user)):
    ride = await db.rides.find_one({"id": ride_id}, {"_id": 0})
    if not ride:
        raise HTTPException(status_code=404, detail="المشوار غير موجود")
    if ride["driver_id"] == current["id"]:
        raise HTTPException(status_code=400, detail="لا يمكنك أخذ مشوارك الخاص")
    if ride.get("taken_by_id"):
        raise HTTPException(status_code=400, detail="المشوار تم أخذه")
    # Atomic claim: only assign taken_by_id if still null
    now_iso = datetime.now(timezone.utc).isoformat()
    claim = await db.rides.update_one(
        {"id": ride_id, "taken_by_id": None},
        {"$set": {
            "taken_by_id": current["id"],
            "taken_by_name": current.get("name") or "سائق",
            "taken_by_phone": current["phone"],
            "taken_at": now_iso,
        }, "$addToSet": {"bookings": current["id"]}},
    )
    if claim.modified_count == 0:
        raise HTTPException(status_code=400, detail="المشوار تم أخذه للتو")
    updated = await db.rides.find_one({"id": ride_id}, {"_id": 0})
    # Notify the poster
    await push_to_user(
        ride["driver_id"],
        "أحدهم أخذ مشوارك!",
        f"{current.get('name') or 'سائق'} أخذ المشوار من {ride['from_address']} إلى {ride['to_address']}",
        {"type": "ride_taken", "ride_id": ride_id},
    )
    return clean_ride(dict(updated))


@api_router.delete("/rides/{ride_id}")
async def delete_ride(ride_id: str, current=Depends(get_current_user)):
    ride = await db.rides.find_one({"id": ride_id}, {"_id": 0})
    if not ride:
        raise HTTPException(status_code=404, detail="المشوار غير موجود")
    if ride["driver_id"] != current["id"]:
        raise HTTPException(status_code=403, detail="غير مصرح")
    # Notify all bookers
    for booker_id in ride.get("bookings", []):
        await push_to_user(
            booker_id,
            "تم إلغاء المشوار",
            f"السائق ألغى المشوار من {ride['from_address']} إلى {ride['to_address']}",
            {"type": "ride_cancelled", "ride_id": ride_id},
        )
    await db.rides.delete_one({"id": ride_id})
    return {"ok": True}


# ---------- Chat ----------
@api_router.get("/chat/messages")
async def list_messages(current=Depends(get_current_user)):
    msgs = await db.chat_messages.find({}, {"_id": 0}).sort("created_at", -1).limit(200).to_list(200)
    msgs.reverse()
    return [clean_msg(dict(m)) for m in msgs]


@api_router.post("/chat/messages")
async def send_message(req: ChatSendReq, current=Depends(get_current_user)):
    text = req.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="الرسالة فارغة")
    msg = ChatMessage(
        user_id=current["id"],
        user_name=current.get("name") or "سائق",
        text=text,
    )
    doc = msg.model_dump()
    await db.chat_messages.insert_one(dict(doc))
    return clean_msg(dict(doc))


# ---------- Private 1-to-1 chat ----------
def clean_conv(c: dict, me_id: str, other_user: Optional[dict] = None, unread: int = 0) -> dict:
    c.pop("_id", None)
    if isinstance(c.get("last_message_at"), datetime):
        c["last_message_at"] = c["last_message_at"].isoformat()
    if isinstance(c.get("created_at"), datetime):
        c["created_at"] = c["created_at"].isoformat()
    c["unread"] = unread
    if other_user is not None:
        c["other"] = {
            "id": other_user.get("id"),
            "name": other_user.get("name") or "سائق",
            "phone": other_user.get("phone"),
            "car_model": other_user.get("car_model"),
        }
    return c


def clean_pm(m: dict) -> dict:
    m.pop("_id", None)
    if isinstance(m.get("created_at"), datetime):
        m["created_at"] = m["created_at"].isoformat()
    return m


@api_router.get("/chat/drivers")
async def list_drivers(current=Depends(get_current_user)):
    users = await db.users.find(
        {"id": {"$ne": current["id"]}, "profile_completed": True},
        {"_id": 0, "id": 1, "name": 1, "phone": 1, "car_model": 1},
    ).limit(100).to_list(100)
    return users


@api_router.get("/chat/conversations")
async def list_conversations(current=Depends(get_current_user)):
    convs = await db.conversations.find(
        {"participants": current["id"]}, {"_id": 0}
    ).sort("last_message_at", -1).limit(100).to_list(100)
    if not convs:
        return []
    # Batch fetch other users
    other_ids = [
        next((p for p in c.get("participants", []) if p != current["id"]), None)
        for c in convs
    ]
    other_ids_clean = [oid for oid in other_ids if oid]
    users_list = await db.users.find(
        {"id": {"$in": other_ids_clean}}, {"_id": 0}
    ).to_list(len(other_ids_clean) or 1)
    users_map = {u["id"]: u for u in users_list}
    # Batch unread counts
    conv_ids = [c["id"] for c in convs]
    unread_pipeline = [
        {"$match": {
            "conversation_id": {"$in": conv_ids},
            "sender_id": {"$ne": current["id"]},
            "read_by": {"$ne": current["id"]},
        }},
        {"$group": {"_id": "$conversation_id", "count": {"$sum": 1}}},
    ]
    unread_map = {
        r["_id"]: r["count"]
        async for r in db.private_messages.aggregate(unread_pipeline)
    }
    result = []
    for c, other_id in zip(convs, other_ids):
        other = users_map.get(other_id) if other_id else None
        result.append(clean_conv(dict(c), current["id"], other, unread_map.get(c["id"], 0)))
    return result


@api_router.post("/chat/conversations")
async def open_conversation(req: StartConversationReq, current=Depends(get_current_user)):
    other_id = req.other_user_id
    if other_id == current["id"]:
        raise HTTPException(status_code=400, detail="لا يمكنك محادثة نفسك")
    other = await db.users.find_one({"id": other_id}, {"_id": 0})
    if not other:
        raise HTTPException(status_code=404, detail="السائق غير موجود")
    existing = await db.conversations.find_one(
        {"participants": {"$all": [current["id"], other_id], "$size": 2}}, {"_id": 0}
    )
    if existing:
        return clean_conv(dict(existing), current["id"], other, 0)
    conv = Conversation(participants=[current["id"], other_id])
    doc = conv.model_dump()
    await db.conversations.insert_one(dict(doc))
    return clean_conv(dict(doc), current["id"], other, 0)


@api_router.get("/chat/conversations/{conv_id}/messages")
async def list_private_messages(conv_id: str, current=Depends(get_current_user)):
    conv = await db.conversations.find_one({"id": conv_id}, {"_id": 0})
    if not conv or current["id"] not in conv.get("participants", []):
        raise HTTPException(status_code=404, detail="المحادثة غير موجودة")
    msgs = await db.private_messages.find(
        {"conversation_id": conv_id}, {"_id": 0}
    ).sort("created_at", 1).to_list(1000)
    return [clean_pm(dict(m)) for m in msgs]


@api_router.post("/chat/conversations/{conv_id}/messages")
async def send_private_message(conv_id: str, req: PrivateMessageSendReq, current=Depends(get_current_user)):
    conv = await db.conversations.find_one({"id": conv_id}, {"_id": 0})
    if not conv or current["id"] not in conv.get("participants", []):
        raise HTTPException(status_code=404, detail="المحادثة غير موجودة")
    if req.type not in ("text", "image", "voice"):
        raise HTTPException(status_code=400, detail="نوع الرسالة غير صحيح")
    if req.type == "text" and not req.content.strip():
        raise HTTPException(status_code=400, detail="الرسالة فارغة")
    if req.type in ("image", "voice") and not req.media_base64:
        raise HTTPException(status_code=400, detail="الوسائط فارغة")

    msg = PrivateMessage(
        conversation_id=conv_id,
        sender_id=current["id"],
        type=req.type,
        content=req.content.strip() if req.type == "text" else ("صورة" if req.type == "image" else "رسالة صوتية"),
        media_base64=req.media_base64,
        duration_ms=req.duration_ms,
        read_by=[current["id"]],
    )
    doc = msg.model_dump()
    await db.private_messages.insert_one(dict(doc))

    # Update conversation preview
    await db.conversations.update_one(
        {"id": conv_id},
        {"$set": {
            "last_message": doc["content"],
            "last_message_type": doc["type"],
            "last_message_at": doc["created_at"],
            "last_sender_id": current["id"],
        }},
    )

    # Push notify the other participant
    other_id = next((p for p in conv["participants"] if p != current["id"]), None)
    if other_id:
        title = current.get("name") or "سائق"
        body = doc["content"] if doc["type"] == "text" else doc["content"]
        await push_to_user(other_id, title, body, {"type": "chat", "conversation_id": conv_id})

    return clean_pm(dict(doc))


@api_router.post("/chat/conversations/{conv_id}/read")
async def mark_conversation_read(conv_id: str, current=Depends(get_current_user)):
    conv = await db.conversations.find_one({"id": conv_id}, {"_id": 0})
    if not conv or current["id"] not in conv.get("participants", []):
        raise HTTPException(status_code=404, detail="المحادثة غير موجودة")
    await db.private_messages.update_many(
        {"conversation_id": conv_id, "sender_id": {"$ne": current["id"]}, "read_by": {"$ne": current["id"]}},
        {"$addToSet": {"read_by": current["id"]}},
    )
    return {"ok": True}


@api_router.post("/chat/conversations/{conv_id}/typing")
async def set_typing(conv_id: str, current=Depends(get_current_user)):
    conv = await db.conversations.find_one({"id": conv_id}, {"_id": 0})
    if not conv or current["id"] not in conv.get("participants", []):
        raise HTTPException(status_code=404, detail="المحادثة غير موجودة")
    await db.typing.update_one(
        {"conversation_id": conv_id, "user_id": current["id"]},
        {"$set": {
            "conversation_id": conv_id,
            "user_id": current["id"],
            "ts": datetime.now(timezone.utc),
        }},
        upsert=True,
    )
    return {"ok": True}


@api_router.get("/chat/conversations/{conv_id}/typing")
async def get_typing(conv_id: str, current=Depends(get_current_user)):
    conv = await db.conversations.find_one({"id": conv_id}, {"_id": 0})
    if not conv or current["id"] not in conv.get("participants", []):
        raise HTTPException(status_code=404, detail="المحادثة غير موجودة")
    threshold = datetime.now(timezone.utc) - timedelta(seconds=5)
    other_id = next((p for p in conv["participants"] if p != current["id"]), None)
    rec = await db.typing.find_one({"conversation_id": conv_id, "user_id": other_id, "ts": {"$gte": threshold}})
    return {"typing": bool(rec)}


@api_router.get("/")
async def root():
    return {"message": "Drivers community API", "ok": True}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


@app.on_event("startup")
async def startup_indexes():
    await db.users.create_index("id", unique=True)
    await db.users.create_index("phone", unique=True)
    await db.rides.create_index("id", unique=True)
    await db.rides.create_index("driver_id")
    await db.chat_messages.create_index("created_at")
    await db.conversations.create_index("id", unique=True)
    await db.conversations.create_index("participants")
    await db.private_messages.create_index("conversation_id")
    await db.private_messages.create_index([("conversation_id", 1), ("created_at", 1)])
    await db.typing.create_index([("conversation_id", 1), ("user_id", 1)], unique=True)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
