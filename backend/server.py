from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import logging
import uuid
import jwt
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
JWT_SECRET = os.environ.get("JWT_SECRET", "change-me-in-prod-super-secret-key-123456")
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
    from_address: str
    to_address: str
    depart_at: str  # free text date/time
    seats: int
    price: float
    notes: Optional[str] = ""
    bookings: List[str] = Field(default_factory=list)  # user ids
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class RideCreateReq(BaseModel):
    from_address: str
    to_address: str
    depart_at: str
    seats: int
    price: float
    notes: Optional[str] = ""


class ChatMessage(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    user_name: str
    text: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ChatSendReq(BaseModel):
    text: str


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
    if isinstance(u.get("created_at"), datetime):
        u["created_at"] = u["created_at"].isoformat()
    return u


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


# ---------- Rides ----------
@api_router.get("/rides")
async def list_rides(current=Depends(get_current_user)):
    rides = await db.rides.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return [clean_ride(dict(r)) for r in rides]


@api_router.post("/rides")
async def create_ride(req: RideCreateReq, current=Depends(get_current_user)):
    if not current.get("profile_completed"):
        raise HTTPException(status_code=400, detail="يرجى إكمال الملف الشخصي أولاً")
    ride = Ride(
        driver_id=current["id"],
        driver_name=current.get("name") or "سائق",
        driver_phone=current["phone"],
        from_address=req.from_address,
        to_address=req.to_address,
        depart_at=req.depart_at,
        seats=req.seats,
        price=req.price,
        notes=req.notes or "",
    )
    doc = ride.model_dump()
    await db.rides.insert_one(dict(doc))
    return clean_ride(dict(doc))


@api_router.get("/rides/my")
async def my_rides(current=Depends(get_current_user)):
    rides = await db.rides.find(
        {"driver_id": current["id"]}, {"_id": 0}
    ).sort("created_at", -1).to_list(500)
    return [clean_ride(dict(r)) for r in rides]


@api_router.get("/rides/booked")
async def booked_rides(current=Depends(get_current_user)):
    rides = await db.rides.find(
        {"bookings": current["id"]}, {"_id": 0}
    ).sort("created_at", -1).to_list(500)
    return [clean_ride(dict(r)) for r in rides]


@api_router.post("/rides/{ride_id}/book")
async def book_ride(ride_id: str, current=Depends(get_current_user)):
    ride = await db.rides.find_one({"id": ride_id}, {"_id": 0})
    if not ride:
        raise HTTPException(status_code=404, detail="المشوار غير موجود")
    if ride["driver_id"] == current["id"]:
        raise HTTPException(status_code=400, detail="لا يمكنك حجز مشوارك الخاص")
    if current["id"] in ride.get("bookings", []):
        raise HTTPException(status_code=400, detail="لقد حجزت هذا المشوار مسبقاً")
    if len(ride.get("bookings", [])) >= ride["seats"]:
        raise HTTPException(status_code=400, detail="لا توجد مقاعد متاحة")
    await db.rides.update_one(
        {"id": ride_id}, {"$push": {"bookings": current["id"]}}
    )
    updated = await db.rides.find_one({"id": ride_id}, {"_id": 0})
    return clean_ride(dict(updated))


@api_router.delete("/rides/{ride_id}")
async def delete_ride(ride_id: str, current=Depends(get_current_user)):
    ride = await db.rides.find_one({"id": ride_id}, {"_id": 0})
    if not ride:
        raise HTTPException(status_code=404, detail="المشوار غير موجود")
    if ride["driver_id"] != current["id"]:
        raise HTTPException(status_code=403, detail="غير مصرح")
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


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
