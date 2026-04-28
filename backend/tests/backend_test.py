"""
Vitabitz Sales CRM - Backend API tests
Schema: outlets (medical stores). Endpoints under /api/outlets.
"""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://sales-vitals.preview.emergentagent.com").rstrip("/")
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
    assert data["user"]["role"] == "salesman"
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


# ---------- Outlets ----------
class TestOutlets:
    def test_create_outlet_as_salesman(self, salesman):
        payload = {
            "medical_name": "TEST Apollo Pharmacy",
            "owner_name": "TEST Ramesh Kumar",
            "phone": "9999900001",
            "city": "Mumbai",
            "address": "Andheri West",
            "gst_number": "27ABCDE1234F1Z5",
            "products": ["Biotin", "Melatonin Ashwagandha"],
            "quantity": 50,
            "order_value": 15000,
            "payment_status": "Partial",
            "payment_received": 7500,
            "visit_date": "2026-01-15",
            "follow_up_date": "2026-02-15",
            "feedback": "Owner interested in combos",
            "notes": "Located near metro",
        }
        r = requests.post(f"{API}/outlets", json=payload, headers=hdr(salesman["token"]), timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["medical_name"] == payload["medical_name"]
        assert data["city"] == "Mumbai"
        assert data["products"] == ["Biotin", "Melatonin Ashwagandha"]
        assert data["order_value"] == 15000
        assert data["payment_status"] == "Partial"
        assert data["salesman_id"] == salesman["user"]["id"]
        assert data["salesman_name"] == salesman["user"]["name"]
        assert "_id" not in data
        assert "id" in data
        salesman["outlet_id"] = data["id"]

        g = requests.get(f"{API}/outlets/{data['id']}", headers=hdr(salesman["token"]), timeout=20)
        assert g.status_code == 200
        assert g.json()["gst_number"] == "27ABCDE1234F1Z5"

    def test_missing_required_field(self, salesman):
        # medical_name required
        r = requests.post(f"{API}/outlets",
                          json={"city": "Mumbai"},
                          headers=hdr(salesman["token"]), timeout=20)
        assert r.status_code == 422

    def test_salesman_cannot_access_other(self, salesman, salesman2):
        r = requests.get(f"{API}/outlets/{salesman['outlet_id']}",
                         headers=hdr(salesman2["token"]), timeout=20)
        assert r.status_code == 403

    def test_admin_can_access_any(self, admin_token, salesman):
        r = requests.get(f"{API}/outlets/{salesman['outlet_id']}",
                         headers=hdr(admin_token), timeout=20)
        assert r.status_code == 200

    def test_list_salesman_sees_only_own(self, salesman, salesman2):
        r = requests.post(f"{API}/outlets",
                         json={"medical_name": "TEST Pune Medical", "city": "Pune",
                               "products": ["Kids Multivitamin"], "order_value": 5000,
                               "payment_status": "Paid", "payment_received": 5000},
                         headers=hdr(salesman2["token"]), timeout=20)
        assert r.status_code == 200
        salesman2["outlet_id"] = r.json()["id"]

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
        r = requests.get(f"{API}/outlets", params={"city": "Mumbai"}, headers=hdr(admin_token), timeout=20)
        assert r.status_code == 200
        for o in r.json():
            assert o["city"].lower() == "mumbai"

    def test_filter_by_payment_status(self, admin_token):
        r = requests.get(f"{API}/outlets", params={"payment_status": "Partial"},
                         headers=hdr(admin_token), timeout=20)
        assert r.status_code == 200
        for o in r.json():
            assert o["payment_status"] == "Partial"

    def test_filter_by_salesman_id(self, admin_token, salesman):
        r = requests.get(f"{API}/outlets", params={"salesman_id": salesman["user"]["id"]},
                         headers=hdr(admin_token), timeout=20)
        assert r.status_code == 200
        for o in r.json():
            assert o["salesman_id"] == salesman["user"]["id"]

    def test_search_by_medical_name(self, admin_token):
        r = requests.get(f"{API}/outlets", params={"search": "Apollo Pharmacy"},
                         headers=hdr(admin_token), timeout=20)
        assert r.status_code == 200
        names = [o["medical_name"] for o in r.json()]
        assert any("TEST Apollo Pharmacy" in n for n in names)

    def test_update_outlet(self, salesman):
        oid = salesman["outlet_id"]
        update = {
            "medical_name": "TEST Apollo Pharmacy Updated",
            "city": "Mumbai",
            "products": ["Biotin", "Magnesium Glycinate"],
            "quantity": 75,
            "order_value": 20000,
            "payment_status": "Paid",
            "payment_received": 20000,
        }
        r = requests.patch(f"{API}/outlets/{oid}", json=update, headers=hdr(salesman["token"]), timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["medical_name"] == "TEST Apollo Pharmacy Updated"
        assert d["payment_status"] == "Paid"
        assert d["order_value"] == 20000

        g = requests.get(f"{API}/outlets/{oid}", headers=hdr(salesman["token"]), timeout=20).json()
        assert g["medical_name"] == "TEST Apollo Pharmacy Updated"
        assert "Magnesium Glycinate" in g["products"]

    def test_salesman_cannot_update_other(self, salesman2, salesman):
        r = requests.patch(f"{API}/outlets/{salesman['outlet_id']}",
                           json={"medical_name": "Hacked", "city": "X"},
                           headers=hdr(salesman2["token"]), timeout=20)
        assert r.status_code == 403

    def test_get_404(self, admin_token):
        r = requests.get(f"{API}/outlets/nonexistent-xyz", headers=hdr(admin_token), timeout=20)
        assert r.status_code == 404

    def test_salesman_cannot_delete_other(self, salesman2, salesman):
        r = requests.delete(f"{API}/outlets/{salesman['outlet_id']}",
                            headers=hdr(salesman2["token"]), timeout=20)
        assert r.status_code == 403

    def test_delete_outlet_and_verify(self, salesman2):
        oid = salesman2["outlet_id"]
        r = requests.delete(f"{API}/outlets/{oid}", headers=hdr(salesman2["token"]), timeout=20)
        assert r.status_code == 200
        g = requests.get(f"{API}/outlets/{oid}", headers=hdr(salesman2["token"]), timeout=20)
        assert g.status_code == 404


# ---------- Stats / Users / CSV ----------
class TestStatsUsersCSV:
    def test_stats_admin(self, admin_token):
        r = requests.get(f"{API}/stats", headers=hdr(admin_token), timeout=20)
        assert r.status_code == 200
        d = r.json()
        for k in ("total_outlets", "cities_covered", "top_cities",
                  "total_order_value", "total_received", "pending_count",
                  "total_salesmen", "salesman_performance"):
            assert k in d, f"missing {k}"
        assert isinstance(d["top_cities"], list)
        if d["top_cities"]:
            tc = d["top_cities"][0]
            for k in ("city", "count", "value"):
                assert k in tc
        assert isinstance(d["salesman_performance"], list)
        if d["salesman_performance"]:
            sp = d["salesman_performance"][0]
            for k in ("salesman_id", "salesman_name", "count", "value"):
                assert k in sp
        assert isinstance(d["total_order_value"], (int, float))

    def test_stats_salesman_scoped(self, salesman):
        r = requests.get(f"{API}/stats", headers=hdr(salesman["token"]), timeout=20)
        assert r.status_code == 200
        d = r.json()
        for k in ("total_outlets", "cities_covered", "top_cities",
                  "total_order_value", "total_received", "pending_count"):
            assert k in d
        assert "total_salesmen" not in d
        assert "salesman_performance" not in d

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
        r = requests.get(f"{API}/outlets/export/csv", headers=hdr(admin_token), timeout=20)
        assert r.status_code == 200, r.text
        assert "text/csv" in r.headers.get("content-type", "")
        body = r.text
        header = body.split("\n")[0]
        for col in ("medical_name", "owner_name", "products", "order_value",
                    "payment_status", "payment_received", "salesman_name"):
            assert col in header

    def test_export_csv_salesman(self, salesman):
        r = requests.get(f"{API}/outlets/export/csv", headers=hdr(salesman["token"]), timeout=20)
        assert r.status_code == 200
        lines = [l for l in r.text.strip().split("\n") if l]
        assert len(lines) >= 2  # header + at least 1 outlet


# ---------- Cleanup ----------
@pytest.fixture(scope="session", autouse=True)
def _cleanup(admin_token, salesman):
    yield
    try:
        if "outlet_id" in salesman:
            requests.delete(f"{API}/outlets/{salesman['outlet_id']}",
                            headers=hdr(admin_token), timeout=10)
    except Exception:
        pass
