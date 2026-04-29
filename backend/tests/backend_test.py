"""
Vitabitz Sales CRM - Backend API tests (iteration 3)
Schema: product_lines [{name, rate, qty, gst}], order_value auto-computed.
Endpoints: /api/auth/*, /api/outlets, /api/outlets/{id}, /api/outlets/{id}/invoice,
           /api/outlets/export/{csv,excel,pdf}, /api/stats, /api/users
"""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@vitabitz.com"
ADMIN_PASSWORD = "admin123"


# ---------- Fixtures ----------
@pytest.fixture(scope="session")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=20)
    assert r.status_code == 200, f"Admin login failed: {r.status_code} {r.text}"
    data = r.json()
    assert "token" in data and data["user"]["role"] == "admin"
    return data["token"]


@pytest.fixture(scope="session")
def salesman():
    suffix = uuid.uuid4().hex[:8]
    payload = {
        "email": f"TEST_sales_{suffix}@vitabitz-qa.com",
        "password": "salesPass123",
        "name": f"TEST Sales {suffix}",
        "city": "Mumbai",
    }
    r = requests.post(f"{API}/auth/register", json=payload, timeout=20)
    assert r.status_code == 200, f"Register failed: {r.status_code} {r.text}"
    data = r.json()
    return {"token": data["token"], "user": data["user"]}


@pytest.fixture(scope="session")
def salesman2():
    suffix = uuid.uuid4().hex[:8]
    payload = {
        "email": f"TEST_sales2_{suffix}@vitabitz-qa.com",
        "password": "salesPass123",
        "name": f"TEST Sales2 {suffix}",
        "city": "Pune",
    }
    r = requests.post(f"{API}/auth/register", json=payload, timeout=20)
    assert r.status_code == 200
    return {"token": r.json()["token"], "user": r.json()["user"]}


def hdr(token):
    return {"Authorization": f"Bearer {token}"}


# ---------- Auth ----------
class TestAuth:
    def test_login_admin_success(self, admin_token):
        assert isinstance(admin_token, str) and len(admin_token) > 20

    def test_login_invalid_credentials(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"}, timeout=20)
        assert r.status_code == 401

    def test_register_duplicate(self, salesman):
        r = requests.post(f"{API}/auth/register", json={
            "email": salesman["user"]["email"], "password": "abcdef", "name": "dup"}, timeout=20)
        assert r.status_code == 400

    def test_me_with_bearer(self, admin_token):
        r = requests.get(f"{API}/auth/me", headers=hdr(admin_token), timeout=20)
        assert r.status_code == 200
        assert r.json()["email"] == ADMIN_EMAIL

    def test_me_without_token(self):
        r = requests.get(f"{API}/auth/me", timeout=20)
        assert r.status_code == 401

    def test_login_sets_httponly_cookie(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=20)
        sc = r.headers.get("set-cookie", "")
        assert "access_token=" in sc
        assert "httponly" in sc.lower()


# ---------- Outlets (product_lines schema) ----------
class TestOutlets:
    def test_create_outlet_auto_computes_order_value(self, salesman):
        # 100 * 5 * (1 + 12%) + 200 * 2 * (1+18%) = 560 + 472 = 1032
        payload = {
            "medical_name": "TEST Apollo Pharmacy",
            "owner_name": "TEST Ramesh Kumar",
            "phone": "9999900001",
            "city": "Mumbai",
            "address": "Andheri West",
            "gst_number": "27ABCDE1234F1Z5",
            "product_lines": [
                {"name": "Biotin", "rate": 100, "qty": 5, "gst": 12},
                {"name": "Melatonin", "rate": 200, "qty": 2, "gst": 18},
            ],
            "payment_status": "Partial",
            "payment_received": 500,
            "visit_date": "2026-01-15",
            "follow_up_date": "2026-02-15",
            "feedback": "Owner interested",
            "notes": "Near metro",
        }
        r = requests.post(f"{API}/outlets", json=payload, headers=hdr(salesman["token"]), timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["medical_name"] == payload["medical_name"]
        assert data["city"] == "Mumbai"
        assert len(data["product_lines"]) == 2
        # Server-side auto-compute
        assert abs(data["order_value"] - 1032.0) < 0.01, f"got {data['order_value']}"
        assert data["payment_status"] == "Partial"
        assert data["salesman_id"] == salesman["user"]["id"]
        assert "_id" not in data
        salesman["outlet_id"] = data["id"]

    def test_missing_required_field(self, salesman):
        r = requests.post(f"{API}/outlets", json={"city": "Mumbai"},
                          headers=hdr(salesman["token"]), timeout=20)
        assert r.status_code == 422

    def test_list_salesman_sees_only_own(self, salesman, salesman2):
        # create a 2nd salesman outlet
        r = requests.post(f"{API}/outlets", json={
            "medical_name": "TEST Pune Medical", "city": "Pune",
            "product_lines": [{"name": "Kids Multivitamin", "rate": 250, "qty": 4, "gst": 5}],
            "payment_status": "Paid", "payment_received": 1050,
        }, headers=hdr(salesman2["token"]), timeout=20)
        assert r.status_code == 200
        salesman2["outlet_id"] = r.json()["id"]
        # 250*4*1.05 = 1050
        assert abs(r.json()["order_value"] - 1050.0) < 0.01

        own = requests.get(f"{API}/outlets", headers=hdr(salesman["token"]), timeout=20).json()
        ids = [o["id"] for o in own]
        assert salesman["outlet_id"] in ids
        assert salesman2["outlet_id"] not in ids
        assert all(o["salesman_id"] == salesman["user"]["id"] for o in own)

    def test_list_admin_sees_all(self, admin_token, salesman, salesman2):
        r = requests.get(f"{API}/outlets", headers=hdr(admin_token), timeout=20)
        assert r.status_code == 200
        ids = [o["id"] for o in r.json()]
        assert salesman["outlet_id"] in ids
        assert salesman2["outlet_id"] in ids

    def test_filter_by_city(self, admin_token):
        r = requests.get(f"{API}/outlets", params={"city": "Mumbai"},
                         headers=hdr(admin_token), timeout=20)
        assert r.status_code == 200
        for o in r.json():
            assert o["city"].lower() == "mumbai"

    def test_filter_by_payment_status(self, admin_token):
        r = requests.get(f"{API}/outlets", params={"payment_status": "Partial"},
                         headers=hdr(admin_token), timeout=20)
        assert r.status_code == 200
        for o in r.json():
            assert o["payment_status"] == "Partial"

    def test_search_by_medical_name(self, admin_token):
        r = requests.get(f"{API}/outlets", params={"search": "Apollo Pharmacy"},
                         headers=hdr(admin_token), timeout=20)
        assert r.status_code == 200
        names = [o["medical_name"] for o in r.json()]
        assert any("TEST Apollo Pharmacy" in n for n in names)

    def test_update_outlet_recomputes_order_value(self, salesman):
        oid = salesman["outlet_id"]
        update = {
            "medical_name": "TEST Apollo Pharmacy Updated",
            "city": "Mumbai",
            "product_lines": [
                {"name": "Biotin", "rate": 100, "qty": 10, "gst": 12},
            ],
            "payment_status": "Paid",
            "payment_received": 1120,
        }
        r = requests.patch(f"{API}/outlets/{oid}", json=update, headers=hdr(salesman["token"]), timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["medical_name"] == "TEST Apollo Pharmacy Updated"
        assert d["payment_status"] == "Paid"
        # 100 * 10 * 1.12 = 1120
        assert abs(d["order_value"] - 1120.0) < 0.01

    def test_salesman_cannot_update_other(self, salesman2, salesman):
        r = requests.patch(f"{API}/outlets/{salesman['outlet_id']}",
                           json={"medical_name": "Hacked", "city": "X"},
                           headers=hdr(salesman2["token"]), timeout=20)
        assert r.status_code == 403

    def test_salesman_cannot_delete_other(self, salesman2, salesman):
        r = requests.delete(f"{API}/outlets/{salesman['outlet_id']}",
                            headers=hdr(salesman2["token"]), timeout=20)
        assert r.status_code == 403


# ---------- Invoice PDF (per outlet) ----------
class TestInvoice:
    def test_invoice_admin_any_outlet(self, admin_token, salesman):
        oid = salesman["outlet_id"]
        r = requests.get(f"{API}/outlets/{oid}/invoice", headers=hdr(admin_token), timeout=30)
        assert r.status_code == 200, r.text
        assert "application/pdf" in r.headers.get("content-type", "")
        assert r.content[:4] == b"%PDF"
        cd = r.headers.get("content-disposition", "")
        assert "Vitabitz-Invoice-" in cd
        # Reasonable size for a generated PDF
        assert len(r.content) > 1500

    def test_invoice_salesman_own_outlet(self, salesman):
        oid = salesman["outlet_id"]
        r = requests.get(f"{API}/outlets/{oid}/invoice", headers=hdr(salesman["token"]), timeout=30)
        assert r.status_code == 200
        assert r.content[:4] == b"%PDF"

    def test_invoice_salesman_forbidden_other_outlet(self, salesman2, salesman):
        oid = salesman["outlet_id"]
        r = requests.get(f"{API}/outlets/{oid}/invoice", headers=hdr(salesman2["token"]), timeout=20)
        assert r.status_code == 403

    def test_invoice_404_bad_id(self, admin_token):
        r = requests.get(f"{API}/outlets/nonexistent-xyz-123/invoice",
                         headers=hdr(admin_token), timeout=20)
        assert r.status_code == 404

    def test_invoice_unauthenticated(self, salesman):
        r = requests.get(f"{API}/outlets/{salesman['outlet_id']}/invoice", timeout=20)
        assert r.status_code == 401


# ---------- Stats / Users / Exports ----------
class TestStatsUsersExports:
    def test_stats_admin_includes_outstanding(self, admin_token):
        r = requests.get(f"{API}/stats", headers=hdr(admin_token), timeout=20)
        assert r.status_code == 200
        d = r.json()
        for k in ("total_outlets", "cities_covered", "top_cities",
                  "total_order_value", "total_received", "outstanding",
                  "pending_count", "total_salesmen", "salesman_performance"):
            assert k in d, f"missing {k}"
        # outstanding == max(0, total_order_value - total_received)
        expected = max(0.0, round((d["total_order_value"] or 0) - (d["total_received"] or 0), 2))
        assert abs(d["outstanding"] - expected) < 0.01

    def test_stats_salesman_scoped_with_outstanding(self, salesman):
        r = requests.get(f"{API}/stats", headers=hdr(salesman["token"]), timeout=20)
        assert r.status_code == 200
        d = r.json()
        for k in ("total_outlets", "cities_covered", "top_cities",
                  "total_order_value", "total_received", "outstanding", "pending_count"):
            assert k in d
        assert "total_salesmen" not in d
        assert "salesman_performance" not in d
        assert isinstance(d["outstanding"], (int, float))
        assert d["outstanding"] >= 0

    def test_users_admin_only(self, admin_token, salesman):
        r1 = requests.get(f"{API}/users", headers=hdr(admin_token), timeout=20)
        assert r1.status_code == 200
        users = r1.json()
        assert isinstance(users, list) and len(users) >= 1
        for u in users:
            assert "password_hash" not in u
            assert "_id" not in u

        r2 = requests.get(f"{API}/users", headers=hdr(salesman["token"]), timeout=20)
        assert r2.status_code == 403

    def test_export_csv_admin(self, admin_token):
        r = requests.get(f"{API}/outlets/export/csv", headers=hdr(admin_token), timeout=30)
        assert r.status_code == 200
        assert "text/csv" in r.headers.get("content-type", "")
        header = r.text.split("\n")[0]
        for col in ("medical_name", "owner_name", "products_summary", "order_value",
                    "payment_status", "payment_received", "salesman_name"):
            assert col in header

    def test_export_excel_admin(self, admin_token):
        r = requests.get(f"{API}/outlets/export/excel", headers=hdr(admin_token), timeout=30)
        assert r.status_code == 200
        ct = r.headers.get("content-type", "")
        assert "spreadsheetml" in ct or "officedocument" in ct
        # XLSX is a ZIP -> starts with PK
        assert r.content[:2] == b"PK"
        assert len(r.content) > 500

    def test_export_pdf_admin(self, admin_token):
        r = requests.get(f"{API}/outlets/export/pdf", headers=hdr(admin_token), timeout=30)
        assert r.status_code == 200
        assert "application/pdf" in r.headers.get("content-type", "")
        assert r.content[:4] == b"%PDF"
        assert len(r.content) > 1500

    def test_export_pdf_salesman_scoped(self, salesman):
        r = requests.get(f"{API}/outlets/export/pdf", headers=hdr(salesman["token"]), timeout=30)
        assert r.status_code == 200
        assert r.content[:4] == b"%PDF"


# ---------- Cleanup ----------
@pytest.fixture(scope="session", autouse=True)
def _cleanup(admin_token, salesman, salesman2):
    yield
    for s in (salesman, salesman2):
        oid = s.get("outlet_id")
        if not oid:
            continue
        try:
            requests.delete(f"{API}/outlets/{oid}", headers=hdr(admin_token), timeout=10)
        except Exception:
            pass
