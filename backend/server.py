from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import io
import csv
import uuid
import logging
import bcrypt
import jwt as pyjwt
from datetime import datetime, timezone, timedelta
from typing import List, Optional

from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, Query
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr


# ========= Setup =========
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ.get('JWT_SECRET', 'change-me-in-production-please-set-jwt-secret')
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = 60 * 24  # 24 hours

app = FastAPI(title="Vitabitz Nutrition CRM")
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


# ========= Helpers =========
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, email: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_MINUTES),
        "type": "access",
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def serialize_user(user: dict) -> dict:
    return {
        "id": user["id"],
        "email": user["email"],
        "name": user["name"],
        "role": user["role"],
        "city": user.get("city", ""),
        "created_at": user.get("created_at"),
    }


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except pyjwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except pyjwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


# ========= Models =========
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=1)
    city: Optional[str] = ""
    role: Optional[str] = "salesman"  # only "salesman" can self-register; admin must be created via seed


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class PatientIn(BaseModel):
    name: str = Field(min_length=1)
    age: Optional[int] = None
    gender: Optional[str] = ""
    phone: Optional[str] = ""
    city: str = Field(min_length=1)
    address: Optional[str] = ""
    medical_condition: Optional[str] = ""
    blood_pressure: Optional[str] = ""
    sugar_level: Optional[str] = ""
    weight: Optional[str] = ""
    height: Optional[str] = ""
    medications: Optional[str] = ""
    allergies: Optional[str] = ""
    doctor_referral: Optional[str] = ""
    notes: Optional[str] = ""


# ========= Auth Endpoints =========
@api_router.post("/auth/register")
async def register(body: RegisterIn, response: Response):
    email = body.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_doc = {
        "id": str(uuid.uuid4()),
        "email": email,
        "name": body.name.strip(),
        "password_hash": hash_password(body.password),
        "role": "salesman",  # public registration always salesman
        "city": (body.city or "").strip(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)
    token = create_access_token(user_doc["id"], user_doc["email"], user_doc["role"])
    response.set_cookie("access_token", token, httponly=True, secure=False, samesite="lax", max_age=ACCESS_TOKEN_MINUTES * 60, path="/")
    return {"user": serialize_user(user_doc), "token": token}


@api_router.post("/auth/login")
async def login(body: LoginIn, response: Response):
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user["id"], user["email"], user["role"])
    response.set_cookie("access_token", token, httponly=True, secure=False, samesite="lax", max_age=ACCESS_TOKEN_MINUTES * 60, path="/")
    return {"user": serialize_user(user), "token": token}


@api_router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}


@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return serialize_user(user)


# ========= Patients =========
@api_router.post("/patients")
async def create_patient(body: PatientIn, user: dict = Depends(get_current_user)):
    now = datetime.now(timezone.utc).isoformat()
    doc = body.model_dump()
    doc.update({
        "id": str(uuid.uuid4()),
        "salesman_id": user["id"],
        "salesman_name": user["name"],
        "salesman_email": user["email"],
        "created_at": now,
        "updated_at": now,
    })
    await db.patients.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/patients")
async def list_patients(
    user: dict = Depends(get_current_user),
    search: Optional[str] = Query(None),
    city: Optional[str] = Query(None),
    salesman_id: Optional[str] = Query(None),
):
    q = {}
    if user["role"] != "admin":
        q["salesman_id"] = user["id"]
    elif salesman_id:
        q["salesman_id"] = salesman_id
    if city:
        q["city"] = {"$regex": f"^{city}$", "$options": "i"}
    if search:
        q["$or"] = [
            {"name": {"$regex": search, "$options": "i"}},
            {"phone": {"$regex": search, "$options": "i"}},
            {"city": {"$regex": search, "$options": "i"}},
            {"medical_condition": {"$regex": search, "$options": "i"}},
        ]
    cursor = db.patients.find(q, {"_id": 0}).sort("created_at", -1)
    items = await cursor.to_list(2000)
    return items


@api_router.get("/patients/{patient_id}")
async def get_patient(patient_id: str, user: dict = Depends(get_current_user)):
    doc = await db.patients.find_one({"id": patient_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Patient not found")
    if user["role"] != "admin" and doc["salesman_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    return doc


@api_router.patch("/patients/{patient_id}")
async def update_patient(patient_id: str, body: PatientIn, user: dict = Depends(get_current_user)):
    doc = await db.patients.find_one({"id": patient_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Patient not found")
    if user["role"] != "admin" and doc["salesman_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    update = body.model_dump()
    update["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.patients.update_one({"id": patient_id}, {"$set": update})
    updated = await db.patients.find_one({"id": patient_id}, {"_id": 0})
    return updated


@api_router.delete("/patients/{patient_id}")
async def delete_patient(patient_id: str, user: dict = Depends(get_current_user)):
    doc = await db.patients.find_one({"id": patient_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Patient not found")
    if user["role"] != "admin" and doc["salesman_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    await db.patients.delete_one({"id": patient_id})
    return {"ok": True}


# ========= Stats =========
@api_router.get("/stats")
async def stats(user: dict = Depends(get_current_user)):
    base_q = {} if user["role"] == "admin" else {"salesman_id": user["id"]}

    total = await db.patients.count_documents(base_q)
    cities = await db.patients.distinct("city", base_q)
    cities = [c for c in cities if c]

    pipeline_city = [
        {"$match": base_q},
        {"$group": {"_id": "$city", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 10},
    ]
    by_city = []
    async for row in db.patients.aggregate(pipeline_city):
        by_city.append({"city": row["_id"] or "Unknown", "count": row["count"]})

    result = {
        "total_records": total,
        "cities_covered": len(cities),
        "top_cities": by_city,
    }

    if user["role"] == "admin":
        total_salesmen = await db.users.count_documents({"role": "salesman"})
        result["total_salesmen"] = total_salesmen
        pipeline_sales = [
            {"$group": {"_id": {"id": "$salesman_id", "name": "$salesman_name"}, "count": {"$sum": 1}}},
            {"$sort": {"count": -1}},
            {"$limit": 10},
        ]
        sales_perf = []
        async for row in db.patients.aggregate(pipeline_sales):
            sales_perf.append({"salesman_id": row["_id"]["id"], "salesman_name": row["_id"].get("name") or "—", "count": row["count"]})
        result["salesman_performance"] = sales_perf

    return result


# ========= Users (admin only) =========
@api_router.get("/users")
async def list_users(_: dict = Depends(require_admin)):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    return users


# ========= CSV Export =========
@api_router.get("/patients/export/csv")
async def export_csv(user: dict = Depends(get_current_user)):
    q = {} if user["role"] == "admin" else {"salesman_id": user["id"]}
    items = await db.patients.find(q, {"_id": 0}).sort("created_at", -1).to_list(10000)

    output = io.StringIO()
    fields = [
        "id", "name", "age", "gender", "phone", "city", "address",
        "medical_condition", "blood_pressure", "sugar_level", "weight", "height",
        "medications", "allergies", "doctor_referral", "notes",
        "salesman_name", "salesman_email", "created_at", "updated_at"
    ]
    writer = csv.DictWriter(output, fieldnames=fields, extrasaction="ignore")
    writer.writeheader()
    for it in items:
        writer.writerow(it)
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=vitabitz-patients.csv"},
    )


@api_router.get("/")
async def root():
    return {"message": "Vitabitz Nutrition CRM API", "status": "ok"}


# ========= App wiring =========
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.patients.create_index("salesman_id")
    await db.patients.create_index("city")

    admin_email = os.environ.get("ADMIN_EMAIL", "admin@vitabitz.com").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": admin_email,
            "name": "Vitabitz Admin",
            "password_hash": hash_password(admin_password),
            "role": "admin",
            "city": "",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded admin: {admin_email}")
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one(
            {"email": admin_email},
            {"$set": {"password_hash": hash_password(admin_password), "role": "admin"}},
        )
        logger.info(f"Updated admin password: {admin_email}")


@app.on_event("shutdown")
async def on_shutdown():
    client.close()
