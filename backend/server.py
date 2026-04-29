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


class PartyIn(BaseModel):
    name: str = Field(min_length=1)
    mobile: Optional[str] = ""
    email: Optional[str] = ""
    gstin: Optional[str] = ""
    party_type: Optional[str] = "customer"     # customer | supplier
    billing_address: Optional[str] = ""
    city: Optional[str] = ""
    state: Optional[str] = ""
    opening_balance: Optional[float] = 0
    notes: Optional[str] = ""


class SaleLineIn(BaseModel):
    name: str = ""
    rate: Optional[float] = 0
    qty: Optional[int] = 0
    gst: Optional[float] = 0
    discount: Optional[float] = 0      # percent


class SaleIn(BaseModel):
    party_id: str = Field(min_length=1)
    sale_date: Optional[str] = ""
    due_date: Optional[str] = ""
    line_items: Optional[List[SaleLineIn]] = []
    payment_status: Optional[str] = "Pending"
    payment_received: Optional[float] = 0
    notes: Optional[str] = ""


def _compute_order_value(lines: List[dict]) -> float:
    total = 0.0
    for ln in lines or []:
        rate = float(ln.get("rate") or 0)
        qty = float(ln.get("qty") or 0)
        gst = float(ln.get("gst") or 0)
        total += rate * qty * (1 + gst / 100.0)
    return round(total, 2)


def _compute_sale_totals(lines: List[dict]) -> dict:
    sub = 0.0
    tax = 0.0
    disc = 0.0
    for ln in lines or []:
        rate = float(ln.get("rate") or 0)
        qty = float(ln.get("qty") or 0)
        gst = float(ln.get("gst") or 0)
        discount = float(ln.get("discount") or 0)
        line_sub = rate * qty
        line_disc = line_sub * (discount / 100.0)
        line_taxable = line_sub - line_disc
        line_tax = line_taxable * (gst / 100.0)
        sub += line_sub
        disc += line_disc
        tax += line_tax
    grand = round(sub - disc + tax, 2)
    return {
        "subtotal": round(sub, 2),
        "discount_total": round(disc, 2),
        "tax_total": round(tax, 2),
        "grand_total": grand,
    }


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


@api_router.get("/outlets/{outlet_id}/invoice")
async def outlet_invoice(outlet_id: str, user: dict = Depends(get_current_user)):
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer

    doc_data = await db.outlets.find_one({"id": outlet_id}, {"_id": 0})
    if not doc_data:
        raise HTTPException(status_code=404, detail="Outlet not found")
    if user["role"] != "admin" and doc_data["salesman_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")

    buf = io.BytesIO()
    pdf = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=18 * mm, bottomMargin=18 * mm)
    styles = getSampleStyleSheet()
    ORANGE = colors.HexColor("#E07A3A")
    PURPLE = colors.HexColor("#5E3F8E")
    DARK = colors.HexColor("#1F1B33")
    MUTED = colors.HexColor("#6E6884")
    BORDER = colors.HexColor("#E8DCC4")

    h_brand = ParagraphStyle("brand", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=22, textColor=DARK, alignment=0, leading=24)
    h_sub = ParagraphStyle("sub", parent=styles["Normal"], fontSize=9, textColor=MUTED, leading=11)
    h_label = ParagraphStyle("lbl", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=8, textColor=MUTED, leading=10)
    h_value = ParagraphStyle("val", parent=styles["Normal"], fontName="Helvetica", fontSize=10, textColor=DARK, leading=12)
    h_section = ParagraphStyle("sec", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=10, textColor=PURPLE, leading=12)

    story = []
    invoice_no = "VB-" + (doc_data["id"][:8].upper())
    issued = datetime.now(timezone.utc).strftime("%d %b %Y")

    # Header band
    header_tbl = Table(
        [[
            Paragraph("<b>VITABITZ</b>", h_brand),
            Paragraph(f"<para align='right'><b>INVOICE</b><br/><font size='8' color='#6E6884'># {invoice_no}<br/>{issued}</font></para>", h_value),
        ]],
        colWidths=[100 * mm, 74 * mm],
    )
    header_tbl.setStyle(TableStyle([
        ("LINEBELOW", (0, 0), (-1, -1), 2, ORANGE),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(header_tbl)
    story.append(Paragraph("India's Leading Wellness Brand · Sales CRM Invoice", h_sub))
    story.append(Spacer(1, 12))

    # Bill-to + meta
    bill_to = (
        f"<b>{doc_data.get('medical_name','')}</b><br/>"
        f"<font color='#6E6884'>{doc_data.get('owner_name','') or ''}</font><br/>"
        f"{doc_data.get('address','') or ''}<br/>"
        f"{doc_data.get('city','') or ''}<br/>"
        f"<font color='#6E6884'>Phone: {doc_data.get('phone','') or '—'}</font><br/>"
        f"<font color='#6E6894'>GST: {doc_data.get('gst_number','') or '—'}</font>"
    )
    meta = (
        f"<b>Salesman</b>: {doc_data.get('salesman_name','—')}<br/>"
        f"<font color='#6E6884'>{doc_data.get('salesman_email','')}</font><br/><br/>"
        f"<b>Visit date</b>: {doc_data.get('visit_date') or (doc_data.get('created_at','') or '')[:10]}<br/>"
        f"<b>Payment status</b>: {doc_data.get('payment_status','—')}"
    )
    info_tbl = Table(
        [[
            Paragraph("<b>BILL TO</b>", h_label),
            Paragraph("<b>VISIT INFO</b>", h_label),
        ], [Paragraph(bill_to, h_value), Paragraph(meta, h_value)]],
        colWidths=[90 * mm, 84 * mm],
    )
    info_tbl.setStyle(TableStyle([
        ("BOX", (0, 0), (-1, -1), 0.4, BORDER),
        ("INNERGRID", (0, 0), (-1, -1), 0.3, BORDER),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F4E8D2")),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(info_tbl)
    story.append(Spacer(1, 14))

    # Items table
    lines = doc_data.get("product_lines") or []
    items = [["#", "Product", "Qty", "Rate (₹)", "GST %", "Subtotal (₹)", "Total (₹)"]]
    sub_total = 0.0
    tax_total = 0.0
    for idx, ln in enumerate(lines, start=1):
        rate = float(ln.get("rate") or 0)
        qty = int(ln.get("qty") or 0)
        gst = float(ln.get("gst") or 0)
        subtotal = rate * qty
        tax = subtotal * (gst / 100)
        total = subtotal + tax
        sub_total += subtotal
        tax_total += tax
        items.append([
            str(idx), ln.get("name", "") or "—", str(qty),
            f"{rate:,.2f}", f"{gst:g}%",
            f"{subtotal:,.2f}", f"{total:,.2f}",
        ])

    items_tbl = Table(items, colWidths=[10 * mm, 64 * mm, 14 * mm, 22 * mm, 16 * mm, 24 * mm, 24 * mm], repeatRows=1)
    items_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), PURPLE),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ALIGN", (2, 0), (-1, -1), "RIGHT"),
        ("ALIGN", (0, 0), (1, -1), "LEFT"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#FAF6EE")]),
        ("GRID", (0, 0), (-1, -1), 0.25, BORDER),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(items_tbl)
    story.append(Spacer(1, 10))

    grand = round(sub_total + tax_total, 2)
    received = float(doc_data.get("payment_received") or 0)
    balance = max(0.0, round(grand - received, 2))

    totals = [
        ["Subtotal", f"₹ {sub_total:,.2f}"],
        ["Total GST", f"₹ {tax_total:,.2f}"],
        ["Grand Total", f"₹ {grand:,.2f}"],
        ["Payment Received", f"₹ {received:,.2f}"],
        ["Balance Due", f"₹ {balance:,.2f}"],
    ]
    tot_tbl = Table(totals, colWidths=[40 * mm, 40 * mm], hAlign="RIGHT")
    tot_tbl.setStyle(TableStyle([
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("ALIGN", (1, 0), (1, -1), "RIGHT"),
        ("LINEABOVE", (0, 2), (-1, 2), 0.5, BORDER),
        ("FONTNAME", (0, 2), (-1, 2), "Helvetica-Bold"),
        ("BACKGROUND", (0, 4), (-1, 4), ORANGE),
        ("TEXTCOLOR", (0, 4), (-1, 4), colors.white),
        ("FONTNAME", (0, 4), (-1, 4), "Helvetica-Bold"),
        ("FONTSIZE", (0, 4), (-1, 4), 11),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(tot_tbl)
    story.append(Spacer(1, 16))

    if doc_data.get("notes") or doc_data.get("feedback"):
        story.append(Paragraph("Notes", h_section))
        if doc_data.get("feedback"):
            story.append(Paragraph(f"<b>Chemist feedback:</b> {doc_data['feedback']}", h_value))
        if doc_data.get("notes"):
            story.append(Paragraph(f"<b>Internal notes:</b> {doc_data['notes']}", h_value))
        story.append(Spacer(1, 8))

    story.append(Paragraph(
        "<para align='center'><font size='8' color='#6E6884'>Thank you for stocking Vitabitz.<br/>"
        "This is a system-generated invoice from the Vitabitz Sales CRM.</font></para>",
        h_value,
    ))

    pdf.build(story)
    buf.seek(0)
    fn = f"Vitabitz-Invoice-{invoice_no}.pdf"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={fn}"},
    )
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
    outstanding = max(0.0, round((totals["total"] or 0) - (totals["received"] or 0), 2))

    result = {
        "total_outlets": total,
        "cities_covered": len(cities),
        "top_cities": by_city,
        "total_order_value": totals["total"],
        "total_received": totals["received"],
        "outstanding": outstanding,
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


# ===== Parties =====
@api_router.post("/parties")
async def create_party(body: PartyIn, user: dict = Depends(get_current_user)):
    now = datetime.now(timezone.utc).isoformat()
    doc = body.model_dump()
    doc.update({
        "id": str(uuid.uuid4()),
        "salesman_id": user["id"],
        "salesman_name": user["name"],
        "created_at": now,
        "updated_at": now,
    })
    await db.parties.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/parties")
async def list_parties(
    user: dict = Depends(get_current_user),
    search: Optional[str] = Query(None),
    party_type: Optional[str] = Query(None),
):
    q = {} if user["role"] == "admin" else {"salesman_id": user["id"]}
    if party_type:
        q["party_type"] = party_type
    if search:
        q["$or"] = [
            {"name": {"$regex": search, "$options": "i"}},
            {"mobile": {"$regex": search, "$options": "i"}},
            {"city": {"$regex": search, "$options": "i"}},
            {"gstin": {"$regex": search, "$options": "i"}},
        ]
    items = await db.parties.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)
    return items


@api_router.patch("/parties/{party_id}")
async def update_party(party_id: str, body: PartyIn, user: dict = Depends(get_current_user)):
    doc = await db.parties.find_one({"id": party_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Party not found")
    if user["role"] != "admin" and doc.get("salesman_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    update = body.model_dump()
    update["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.parties.update_one({"id": party_id}, {"$set": update})
    return await db.parties.find_one({"id": party_id}, {"_id": 0})


@api_router.delete("/parties/{party_id}")
async def delete_party(party_id: str, user: dict = Depends(get_current_user)):
    doc = await db.parties.find_one({"id": party_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Party not found")
    if user["role"] != "admin" and doc.get("salesman_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    await db.parties.delete_one({"id": party_id})
    return {"ok": True}


# ===== Sales / Invoices =====
async def _next_invoice_no() -> str:
    count = await db.sales.count_documents({})
    return f"VB-INV-{(count + 1):05d}"


@api_router.post("/sales")
async def create_sale(body: SaleIn, user: dict = Depends(get_current_user)):
    party = await db.parties.find_one({"id": body.party_id}, {"_id": 0})
    if not party:
        raise HTTPException(status_code=400, detail="Party not found")
    now = datetime.now(timezone.utc).isoformat()
    doc = body.model_dump()
    totals = _compute_sale_totals(doc.get("line_items") or [])
    doc.update({
        "id": str(uuid.uuid4()),
        "invoice_no": await _next_invoice_no(),
        "party_name": party.get("name"),
        "party_mobile": party.get("mobile"),
        "party_gstin": party.get("gstin"),
        "party_billing_address": party.get("billing_address"),
        "party_city": party.get("city"),
        "party_state": party.get("state"),
        "salesman_id": user["id"],
        "salesman_name": user["name"],
        "salesman_email": user["email"],
        **totals,
        "created_at": now,
        "updated_at": now,
    })
    await db.sales.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/sales")
async def list_sales(
    user: dict = Depends(get_current_user),
    search: Optional[str] = Query(None),
    payment_status: Optional[str] = Query(None),
    party_id: Optional[str] = Query(None),
):
    q = {} if user["role"] == "admin" else {"salesman_id": user["id"]}
    if payment_status:
        q["payment_status"] = payment_status
    if party_id:
        q["party_id"] = party_id
    if search:
        q["$or"] = [
            {"invoice_no": {"$regex": search, "$options": "i"}},
            {"party_name": {"$regex": search, "$options": "i"}},
            {"party_mobile": {"$regex": search, "$options": "i"}},
        ]
    items = await db.sales.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)
    return items


@api_router.patch("/sales/{sale_id}")
async def update_sale(sale_id: str, body: SaleIn, user: dict = Depends(get_current_user)):
    doc = await db.sales.find_one({"id": sale_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Sale not found")
    if user["role"] != "admin" and doc.get("salesman_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    update = body.model_dump()
    update.update(_compute_sale_totals(update.get("line_items") or []))
    update["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.sales.update_one({"id": sale_id}, {"$set": update})
    return await db.sales.find_one({"id": sale_id}, {"_id": 0})


@api_router.delete("/sales/{sale_id}")
async def delete_sale(sale_id: str, user: dict = Depends(get_current_user)):
    doc = await db.sales.find_one({"id": sale_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Sale not found")
    if user["role"] != "admin" and doc.get("salesman_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    await db.sales.delete_one({"id": sale_id})
    return {"ok": True}


@api_router.get("/sales/{sale_id}/invoice")
async def sale_invoice(sale_id: str, user: dict = Depends(get_current_user)):
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer

    doc_data = await db.sales.find_one({"id": sale_id}, {"_id": 0})
    if not doc_data:
        raise HTTPException(status_code=404, detail="Sale not found")
    if user["role"] != "admin" and doc_data.get("salesman_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")

    buf = io.BytesIO()
    pdf = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18*mm, rightMargin=18*mm, topMargin=18*mm, bottomMargin=18*mm)
    styles = getSampleStyleSheet()
    ORANGE = colors.HexColor("#E07A3A")
    PURPLE = colors.HexColor("#5E3F8E")
    DARK = colors.HexColor("#1F1B33")
    MUTED = colors.HexColor("#6E6884")
    BORDER = colors.HexColor("#E8DCC4")

    h_brand = ParagraphStyle("brand", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=22, textColor=DARK, alignment=0, leading=24)
    h_label = ParagraphStyle("lbl", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=8, textColor=MUTED, leading=10)
    h_value = ParagraphStyle("val", parent=styles["Normal"], fontName="Helvetica", fontSize=10, textColor=DARK, leading=12)
    h_sub = ParagraphStyle("sub", parent=styles["Normal"], fontSize=9, textColor=MUTED, leading=11)

    story = []
    invoice_no = doc_data.get("invoice_no", "")
    sale_date = doc_data.get("sale_date") or (doc_data.get("created_at", "") or "")[:10]

    header_tbl = Table(
        [[
            Paragraph("<b>VITABITZ</b>", h_brand),
            Paragraph(f"<para align='right'><b>TAX INVOICE</b><br/><font size='8' color='#6E6884'># {invoice_no}<br/>{sale_date}</font></para>", h_value),
        ]],
        colWidths=[100*mm, 74*mm],
    )
    header_tbl.setStyle(TableStyle([
        ("LINEBELOW", (0, 0), (-1, -1), 2, ORANGE),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(header_tbl)
    story.append(Paragraph("India's Leading Wellness Brand · Tax Invoice", h_sub))
    story.append(Spacer(1, 12))

    bill_to = (
        f"<b>{doc_data.get('party_name','')}</b><br/>"
        f"{doc_data.get('party_billing_address','') or ''}<br/>"
        f"{doc_data.get('party_city','') or ''} {doc_data.get('party_state','') or ''}<br/>"
        f"<font color='#6E6884'>Phone: {doc_data.get('party_mobile','') or '—'}</font><br/>"
        f"<font color='#6E6884'>GSTIN: {doc_data.get('party_gstin','') or '—'}</font>"
    )
    meta = (
        f"<b>Sold by</b>: {doc_data.get('salesman_name','—')}<br/>"
        f"<font color='#6E6884'>{doc_data.get('salesman_email','')}</font><br/><br/>"
        f"<b>Due date</b>: {doc_data.get('due_date') or '—'}<br/>"
        f"<b>Payment status</b>: {doc_data.get('payment_status','—')}"
    )
    info_tbl = Table(
        [[Paragraph("<b>BILL TO</b>", h_label), Paragraph("<b>INVOICE INFO</b>", h_label)],
         [Paragraph(bill_to, h_value), Paragraph(meta, h_value)]],
        colWidths=[90*mm, 84*mm],
    )
    info_tbl.setStyle(TableStyle([
        ("BOX", (0, 0), (-1, -1), 0.4, BORDER),
        ("INNERGRID", (0, 0), (-1, -1), 0.3, BORDER),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F4E8D2")),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(info_tbl)
    story.append(Spacer(1, 14))

    items = [["#", "Item", "Qty", "Rate", "Disc%", "GST%", "Amount"]]
    for idx, ln in enumerate(doc_data.get("line_items") or [], start=1):
        rate = float(ln.get("rate") or 0)
        qty = int(ln.get("qty") or 0)
        gst = float(ln.get("gst") or 0)
        discount = float(ln.get("discount") or 0)
        sub = rate * qty
        disc_amt = sub * (discount / 100.0)
        taxable = sub - disc_amt
        amount = taxable + taxable * (gst / 100.0)
        items.append([str(idx), ln.get("name", "") or "—", str(qty),
                      f"{rate:,.2f}", f"{discount:g}%", f"{gst:g}%", f"{amount:,.2f}"])
    items_tbl = Table(items, colWidths=[10*mm, 64*mm, 14*mm, 22*mm, 18*mm, 18*mm, 28*mm], repeatRows=1)
    items_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), PURPLE),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ALIGN", (2, 0), (-1, -1), "RIGHT"),
        ("ALIGN", (0, 0), (1, -1), "LEFT"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#FAF6EE")]),
        ("GRID", (0, 0), (-1, -1), 0.25, BORDER),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(items_tbl)
    story.append(Spacer(1, 10))

    grand = float(doc_data.get("grand_total") or 0)
    received = float(doc_data.get("payment_received") or 0)
    balance = max(0.0, round(grand - received, 2))

    totals = [
        ["Subtotal", f"₹ {float(doc_data.get('subtotal') or 0):,.2f}"],
        ["Discount", f"₹ {float(doc_data.get('discount_total') or 0):,.2f}"],
        ["Total GST", f"₹ {float(doc_data.get('tax_total') or 0):,.2f}"],
        ["Grand Total", f"₹ {grand:,.2f}"],
        ["Payment Received", f"₹ {received:,.2f}"],
        ["Balance Due", f"₹ {balance:,.2f}"],
    ]
    tot_tbl = Table(totals, colWidths=[40*mm, 40*mm], hAlign="RIGHT")
    tot_tbl.setStyle(TableStyle([
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("ALIGN", (1, 0), (1, -1), "RIGHT"),
        ("LINEABOVE", (0, 3), (-1, 3), 0.5, BORDER),
        ("FONTNAME", (0, 3), (-1, 3), "Helvetica-Bold"),
        ("BACKGROUND", (0, 5), (-1, 5), ORANGE),
        ("TEXTCOLOR", (0, 5), (-1, 5), colors.white),
        ("FONTNAME", (0, 5), (-1, 5), "Helvetica-Bold"),
        ("FONTSIZE", (0, 5), (-1, 5), 11),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(tot_tbl)
    story.append(Spacer(1, 16))
    if doc_data.get("notes"):
        story.append(Paragraph(f"<b>Notes:</b> {doc_data['notes']}", h_value))
        story.append(Spacer(1, 8))
    story.append(Paragraph(
        "<para align='center'><font size='8' color='#6E6884'>Thank you for your business.<br/>System-generated invoice from Vitabitz Sales CRM.</font></para>",
        h_value,
    ))
    pdf.build(story)
    buf.seek(0)
    fn = f"{invoice_no}.pdf"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={fn}"},
    )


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
    await db.parties.create_index("salesman_id")
    await db.parties.create_index("name")
    await db.sales.create_index("salesman_id")
    await db.sales.create_index("party_id")
    await db.sales.create_index("invoice_no", unique=True, sparse=True)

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
