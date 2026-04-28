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


mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ.get('JWT_SECRET', 'change-me')
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = 60 * 24

app = FastAPI(title="Vitabitz CRM")
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, email: str, role: str) -> str:
    payload = {
        "sub": user_id, "email": email, "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_MINUTES),
        "type": "access",
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def serialize_user(user: dict) -> dict:
    return {
        "id": user["id"], "email": user["email"], "name": user["name"],
        "role": user["role"], "city": user.get("city", ""),
        "created_at": user.get("created_at"),
    }


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        h = request.headers.get("Authorization", "")
        if h.startswith("Bearer "):
            token = h[7:]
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


# ===== Models =====
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=1)
    city: Optional[str] = ""


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ProductLine(BaseModel):
    name: str = ""
    rate: Optional[float] = 0          # per-unit rate (₹)
    qty: Optional[int] = 0
    gst: Optional[float] = 0           # GST % e.g. 12 or 18


class OutletIn(BaseModel):
    medical_name: str = Field(min_length=1)         # Pharmacy / Medical store name
    owner_name: Optional[str] = ""
    phone: Optional[str] = ""
    city: str = Field(min_length=1)
    address: Optional[str] = ""
    gst_number: Optional[str] = ""

    # Per-line product details: name, rate, qty, gst%
    product_lines: Optional[List[ProductLine]] = []
    order_value: Optional[float] = 0                 # auto-computed from lines on save
    payment_status: Optional[str] = "Pending"        # Paid | Pending | Partial
    payment_received: Optional[float] = 0

    visit_date: Optional[str] = ""                   # ISO date string
    follow_up_date: Optional[str] = ""
    feedback: Optional[str] = ""
    notes: Optional[str] = ""


def _compute_order_value(lines: List[dict]) -> float:
    total = 0.0
    for ln in lines or []:
        rate = float(ln.get("rate") or 0)
        qty = float(ln.get("qty") or 0)
        gst = float(ln.get("gst") or 0)
        total += rate * qty * (1 + gst / 100.0)
    return round(total, 2)


# ===== Auth =====
@api_router.post("/auth/register")
async def register(body: RegisterIn, response: Response):
    email = body.email.lower().strip()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    user = {
        "id": str(uuid.uuid4()),
        "email": email,
        "name": body.name.strip(),
        "password_hash": hash_password(body.password),
        "role": "salesman",
        "city": (body.city or "").strip(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user)
    token = create_access_token(user["id"], user["email"], user["role"])
    response.set_cookie("access_token", token, httponly=True, secure=False, samesite="lax", max_age=ACCESS_TOKEN_MINUTES * 60, path="/")
    return {"user": serialize_user(user), "token": token}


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


# ===== Outlets =====
@api_router.post("/outlets")
async def create_outlet(body: OutletIn, user: dict = Depends(get_current_user)):
    now = datetime.now(timezone.utc).isoformat()
    doc = body.model_dump()
    # Auto-compute order_value from product_lines if any are present
    if doc.get("product_lines"):
        doc["order_value"] = _compute_order_value(doc["product_lines"])
    doc.update({
        "id": str(uuid.uuid4()),
        "salesman_id": user["id"],
        "salesman_name": user["name"],
        "salesman_email": user["email"],
        "created_at": now,
        "updated_at": now,
    })
    await db.outlets.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/outlets")
async def list_outlets(
    user: dict = Depends(get_current_user),
    search: Optional[str] = Query(None),
    city: Optional[str] = Query(None),
    salesman_id: Optional[str] = Query(None),
    payment_status: Optional[str] = Query(None),
):
    q = {}
    if user["role"] != "admin":
        q["salesman_id"] = user["id"]
    elif salesman_id:
        q["salesman_id"] = salesman_id
    if city:
        q["city"] = {"$regex": f"^{city}$", "$options": "i"}
    if payment_status:
        q["payment_status"] = payment_status
    if search:
        q["$or"] = [
            {"medical_name": {"$regex": search, "$options": "i"}},
            {"owner_name": {"$regex": search, "$options": "i"}},
            {"phone": {"$regex": search, "$options": "i"}},
            {"city": {"$regex": search, "$options": "i"}},
        ]
    items = await db.outlets.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)
    return items


@api_router.get("/outlets/export/csv")
async def export_csv(user: dict = Depends(get_current_user)):
    q = {} if user["role"] == "admin" else {"salesman_id": user["id"]}
    items = await db.outlets.find(q, {"_id": 0}).sort("created_at", -1).to_list(10000)
    output = io.StringIO()
    fields = [
        "id", "medical_name", "owner_name", "phone", "city", "address", "gst_number",
        "products_summary", "total_qty", "order_value", "payment_status", "payment_received",
        "visit_date", "follow_up_date", "feedback", "notes",
        "salesman_name", "salesman_email", "created_at", "updated_at",
    ]
    writer = csv.DictWriter(output, fieldnames=fields, extrasaction="ignore")
    writer.writeheader()
    for it in items:
        row = {**it}
        lines = it.get("product_lines") or []
        if lines:
            row["products_summary"] = " | ".join(
                f"{ln.get('name','')} (Qty:{ln.get('qty',0)}, Rate:{ln.get('rate',0)}, GST:{ln.get('gst',0)}%)"
                for ln in lines
            )
            row["total_qty"] = sum(int(ln.get("qty") or 0) for ln in lines)
        else:
            row["products_summary"] = ""
            row["total_qty"] = 0
        writer.writerow(row)
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=vitabitz-outlets.csv"},
    )


@api_router.get("/outlets/export/excel")
async def export_excel(user: dict = Depends(get_current_user)):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment

    q = {} if user["role"] == "admin" else {"salesman_id": user["id"]}
    items = await db.outlets.find(q, {"_id": 0}).sort("created_at", -1).to_list(10000)

    wb = Workbook()
    ws = wb.active
    ws.title = "Outlets"

    headers = [
        "Medical / Pharmacy", "Owner", "Phone", "City", "Address", "GST No.",
        "Products Supplied", "Total Qty", "Order Value (₹)",
        "Payment Status", "Payment Received (₹)", "Visit Date", "Follow-up Date",
        "Feedback", "Notes", "Salesman", "Salesman Email", "Created At",
    ]
    ws.append(headers)

    header_fill = PatternFill("solid", fgColor="557A46")
    header_font = Font(bold=True, color="F9F8F3")
    for c, _ in enumerate(headers, start=1):
        cell = ws.cell(row=1, column=c)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="left", vertical="center")

    for it in items:
        lines = it.get("product_lines") or []
        products_summary = " | ".join(
            f"{ln.get('name','')} (Qty:{ln.get('qty',0)}, Rate:₹{ln.get('rate',0)}, GST:{ln.get('gst',0)}%)"
            for ln in lines
        ) if lines else ""
        total_qty = sum(int(ln.get("qty") or 0) for ln in lines)
        ws.append([
            it.get("medical_name", ""), it.get("owner_name", ""), it.get("phone", ""),
            it.get("city", ""), it.get("address", ""), it.get("gst_number", ""),
            products_summary, total_qty, it.get("order_value", 0),
            it.get("payment_status", ""), it.get("payment_received", 0),
            it.get("visit_date", ""), it.get("follow_up_date", ""),
            it.get("feedback", ""), it.get("notes", ""),
            it.get("salesman_name", ""), it.get("salesman_email", ""),
            it.get("created_at", ""),
        ])

    widths = [26, 20, 14, 14, 28, 18, 60, 10, 14, 14, 16, 12, 14, 28, 28, 18, 24, 24]
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[ws.cell(row=1, column=i).column_letter].width = w

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=vitabitz-outlets.xlsx"},
    )


@api_router.get("/outlets/export/pdf")
async def export_pdf(user: dict = Depends(get_current_user)):
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer

    q = {} if user["role"] == "admin" else {"salesman_id": user["id"]}
    items = await db.outlets.find(q, {"_id": 0}).sort("created_at", -1).to_list(10000)

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=12*mm, rightMargin=12*mm, topMargin=14*mm, bottomMargin=12*mm)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("title", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=18, textColor=colors.HexColor("#1A2B1D"), alignment=0)
    sub_style = ParagraphStyle("sub", parent=styles["Normal"], fontSize=9, textColor=colors.HexColor("#6B7B6E"))
    cell_style = ParagraphStyle("cell", parent=styles["Normal"], fontSize=8, leading=10, textColor=colors.HexColor("#1A2B1D"))

    story = [
        Paragraph("Vitabitz · Sales CRM Report", title_style),
        Paragraph(
            f"Role: {user['role'].title()} &nbsp;·&nbsp; Generated: {datetime.now(timezone.utc).strftime('%d %b %Y, %H:%M UTC')} &nbsp;·&nbsp; Records: {len(items)}",
            sub_style,
        ),
        Spacer(1, 8),
    ]

    headers = ["Medical Store", "City", "Products", "Order ₹", "Payment", "Salesman", "Visit"]
    data = [headers]
    for it in items:
        lines = it.get("product_lines") or []
        prods = "<br/>".join(
            f"• {ln.get('name','')} — {ln.get('qty',0)} @ ₹{ln.get('rate',0)} (GST {ln.get('gst',0)}%)"
            for ln in lines
        ) if lines else "—"
        data.append([
            Paragraph(f"<b>{it.get('medical_name','')}</b><br/><font color='#6B7B6E' size='7'>{it.get('owner_name','') or ''} · {it.get('phone','') or ''}</font>", cell_style),
            Paragraph(it.get("city", "—"), cell_style),
            Paragraph(prods, cell_style),
            Paragraph(f"₹ {it.get('order_value', 0):,.0f}", cell_style),
            Paragraph(it.get("payment_status", "—"), cell_style),
            Paragraph(it.get("salesman_name", "—"), cell_style),
            Paragraph(it.get("visit_date") or (it.get("created_at", "") or "")[:10], cell_style),
        ])

    col_widths = [50*mm, 22*mm, 90*mm, 22*mm, 22*mm, 30*mm, 22*mm]
    table = Table(data, repeatRows=1, colWidths=col_widths)
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#557A46")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#F9F8F3")),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, 0), 9),
        ("ALIGN", (0, 0), (-1, 0), "LEFT"),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.HexColor("#F9F8F3"), colors.HexColor("#F2EAD3")]),
        ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#E3D9C1")),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(table)

    doc.build(story)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=vitabitz-outlets.pdf"},
    )


@api_router.get("/outlets/{outlet_id}")
async def get_outlet(outlet_id: str, user: dict = Depends(get_current_user)):
    doc = await db.outlets.find_one({"id": outlet_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Outlet not found")
    if user["role"] != "admin" and doc["salesman_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    return doc


@api_router.patch("/outlets/{outlet_id}")
async def update_outlet(outlet_id: str, body: OutletIn, user: dict = Depends(get_current_user)):
    doc = await db.outlets.find_one({"id": outlet_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Outlet not found")
    if user["role"] != "admin" and doc["salesman_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    update = body.model_dump()
    if update.get("product_lines"):
        update["order_value"] = _compute_order_value(update["product_lines"])
    update["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.outlets.update_one({"id": outlet_id}, {"$set": update})
    updated = await db.outlets.find_one({"id": outlet_id}, {"_id": 0})
    return updated


@api_router.delete("/outlets/{outlet_id}")
async def delete_outlet(outlet_id: str, user: dict = Depends(get_current_user)):
    doc = await db.outlets.find_one({"id": outlet_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Outlet not found")
    if user["role"] != "admin" and doc["salesman_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    await db.outlets.delete_one({"id": outlet_id})
    return {"ok": True}


# ===== Stats =====
@api_router.get("/stats")
async def stats(user: dict = Depends(get_current_user)):
    base_q = {} if user["role"] == "admin" else {"salesman_id": user["id"]}

    total = await db.outlets.count_documents(base_q)
    cities = await db.outlets.distinct("city", base_q)
    cities = [c for c in cities if c]

    pipeline_city = [
        {"$match": base_q},
        {"$group": {"_id": "$city", "count": {"$sum": 1}, "value": {"$sum": "$order_value"}}},
        {"$sort": {"count": -1}}, {"$limit": 10},
    ]
    by_city = []
    async for row in db.outlets.aggregate(pipeline_city):
        by_city.append({"city": row["_id"] or "Unknown", "count": row["count"], "value": row.get("value", 0)})

    # Order value totals
    pipeline_value = [
        {"$match": base_q},
        {"$group": {"_id": None, "total": {"$sum": "$order_value"}, "received": {"$sum": "$payment_received"}}},
    ]
    totals = {"total": 0, "received": 0}
    async for row in db.outlets.aggregate(pipeline_value):
        totals = {"total": row.get("total", 0) or 0, "received": row.get("received", 0) or 0}

    pending_q = {**base_q, "payment_status": {"$in": ["Pending", "Partial"]}}
    pending_count = await db.outlets.count_documents(pending_q)

    result = {
        "total_outlets": total,
        "cities_covered": len(cities),
        "top_cities": by_city,
        "total_order_value": totals["total"],
        "total_received": totals["received"],
        "pending_count": pending_count,
    }

    if user["role"] == "admin":
        total_salesmen = await db.users.count_documents({"role": "salesman"})
        result["total_salesmen"] = total_salesmen
        pipeline_sales = [
            {"$group": {
                "_id": {"id": "$salesman_id", "name": "$salesman_name"},
                "count": {"$sum": 1}, "value": {"$sum": "$order_value"},
            }},
            {"$sort": {"value": -1}}, {"$limit": 10},
        ]
        sales_perf = []
        async for row in db.outlets.aggregate(pipeline_sales):
            sales_perf.append({
                "salesman_id": row["_id"]["id"],
                "salesman_name": row["_id"].get("name") or "—",
                "count": row["count"],
                "value": row.get("value", 0) or 0,
            })
        result["salesman_performance"] = sales_perf

    return result


# ===== Users =====
@api_router.get("/users")
async def list_users(_: dict = Depends(require_admin)):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    return users


@api_router.get("/")
async def root():
    return {"message": "Vitabitz CRM API", "status": "ok"}


app.include_router(api_router)
app.add_middleware(
    CORSMiddleware, allow_credentials=True, allow_origins=["*"],
    allow_methods=["*"], allow_headers=["*"],
)


@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.outlets.create_index("salesman_id")
    await db.outlets.create_index("city")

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


@app.on_event("shutdown")
async def on_shutdown():
    client.close()
