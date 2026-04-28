"""
Vitabitz Nutrition CRM - Backend API tests
Covers: auth (register/login/me/logout), patients CRUD with role enforcement,
search/filter, stats, users (admin), CSV export.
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
    assert "token" in data and "user" in data
    assert data["user"]["role"] == "admin"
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
    assert data["user"]["email"] == payload["email"].lower()
    return {"token": data["token"], "user": data["user"], "password": payload["password"]}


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
    data = r.json()
    return {"token": data["token"], "user": data["user"]}


def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


# ---------- Auth tests ----------
class TestAuth:
    def test_login_admin_success(self, admin_token):
        assert isinstance(admin_token, str) and len(admin_token) > 20

    def test_login_invalid_credentials(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"}, timeout=20)
        assert r.status_code == 401

    def test_login_unknown_email(self):
        r = requests.post(f"{API}/auth/login", json={"email": "nope@example.com", "password": "x"}, timeout=20)
        assert r.status_code == 401

    def test_register_duplicate(self, salesman):
        # try to register same email
        r = requests.post(
            f"{API}/auth/register",
            json={"email": salesman["user"]["email"], "password": "abcdef", "name": "dup"},
            timeout=20,
        )
        assert r.status_code == 400

    def test_register_role_forced_to_salesman(self):
        suffix = uuid.uuid4().hex[:8]
        r = requests.post(
            f"{API}/auth/register",
            json={
                "email": f"TEST_role_{suffix}@vitabitz-qa.com",
                "password": "abcdef",
                "name": "Role Test",
                "role": "admin",  # attempt privilege escalation
            },
            timeout=20,
        )
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "salesman"

    def test_me_with_bearer(self, admin_token):
        r = requests.get(f"{API}/auth/me", headers=auth_headers(admin_token), timeout=20)
        assert r.status_code == 200
        assert r.json()["email"] == ADMIN_EMAIL

    def test_me_without_token(self):
        r = requests.get(f"{API}/auth/me", timeout=20)
        assert r.status_code == 401

    def test_me_invalid_token(self):
        r = requests.get(f"{API}/auth/me", headers={"Authorization": "Bearer not-a-token"}, timeout=20)
        assert r.status_code == 401

    def test_login_sets_httponly_cookie(self):
        s = requests.Session()
        r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=20)
        assert r.status_code == 200
        # Cookie may be filtered by domain but should be present in raw set-cookie
        set_cookie = r.headers.get("set-cookie", "")
        assert "access_token=" in set_cookie
        assert "HttpOnly" in set_cookie or "httponly" in set_cookie.lower()

    def test_logout(self, admin_token):
        r = requests.post(f"{API}/auth/logout", headers=auth_headers(admin_token), timeout=20)
        assert r.status_code == 200
        assert r.json().get("ok") is True


# ---------- Patients tests ----------
class TestPatients:
    def test_create_patient_as_salesman(self, salesman):
        payload = {
            "name": "TEST Patient One",
            "age": 45,
            "gender": "Male",
            "phone": "9999999999",
            "city": "Mumbai",
            "address": "Andheri",
            "medical_condition": "Diabetes",
            "blood_pressure": "130/85",
            "sugar_level": "180",
            "weight": "78",
            "height": "172",
            "medications": "Metformin",
            "allergies": "None",
            "doctor_referral": "Dr. Ref",
            "notes": "Test notes",
        }
        r = requests.post(f"{API}/patients", json=payload, headers=auth_headers(salesman["token"]), timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["name"] == payload["name"]
        assert data["city"] == "Mumbai"
        assert data["salesman_id"] == salesman["user"]["id"]
        assert data["salesman_name"] == salesman["user"]["name"]
        assert "_id" not in data
        assert "id" in data
        salesman["patient_id"] = data["id"]

        # Verify GET by id
        g = requests.get(f"{API}/patients/{data['id']}", headers=auth_headers(salesman["token"]), timeout=20)
        assert g.status_code == 200
        assert g.json()["medical_condition"] == "Diabetes"

    def test_salesman_cannot_access_other_salesman_patient(self, salesman, salesman2):
        pid = salesman["patient_id"]
        r = requests.get(f"{API}/patients/{pid}", headers=auth_headers(salesman2["token"]), timeout=20)
        assert r.status_code == 403

    def test_admin_can_access_any_patient(self, admin_token, salesman):
        pid = salesman["patient_id"]
        r = requests.get(f"{API}/patients/{pid}", headers=auth_headers(admin_token), timeout=20)
        assert r.status_code == 200

    def test_list_patients_salesman_sees_only_own(self, salesman, salesman2):
        # salesman2 creates one
        r = requests.post(
            f"{API}/patients",
            json={"name": "TEST Patient Two", "city": "Pune"},
            headers=auth_headers(salesman2["token"]),
            timeout=20,
        )
        assert r.status_code == 200
        salesman2["patient_id"] = r.json()["id"]

        r1 = requests.get(f"{API}/patients", headers=auth_headers(salesman["token"]), timeout=20).json()
        assert all(p["salesman_id"] == salesman["user"]["id"] for p in r1)
        assert salesman["patient_id"] in [p["id"] for p in r1]
        assert salesman2["patient_id"] not in [p["id"] for p in r1]

    def test_list_patients_admin_sees_all(self, admin_token, salesman, salesman2):
        r = requests.get(f"{API}/patients", headers=auth_headers(admin_token), timeout=20)
        assert r.status_code == 200
        ids = [p["id"] for p in r.json()]
        assert salesman["patient_id"] in ids
        assert salesman2["patient_id"] in ids

    def test_filter_by_city(self, admin_token):
        r = requests.get(f"{API}/patients", params={"city": "Mumbai"}, headers=auth_headers(admin_token), timeout=20)
        assert r.status_code == 200
        for p in r.json():
            assert p["city"].lower() == "mumbai"

    def test_filter_by_salesman_id(self, admin_token, salesman):
        r = requests.get(
            f"{API}/patients",
            params={"salesman_id": salesman["user"]["id"]},
            headers=auth_headers(admin_token),
            timeout=20,
        )
        assert r.status_code == 200
        for p in r.json():
            assert p["salesman_id"] == salesman["user"]["id"]

    def test_search(self, admin_token):
        r = requests.get(f"{API}/patients", params={"search": "Diabetes"}, headers=auth_headers(admin_token), timeout=20)
        assert r.status_code == 200
        names = [p["name"] for p in r.json()]
        assert any("TEST Patient One" in n for n in names)

    def test_update_patient(self, salesman):
        pid = salesman["patient_id"]
        update = {
            "name": "TEST Patient One Updated",
            "city": "Mumbai",
            "age": 46,
            "medical_condition": "Diabetes Type 2",
        }
        r = requests.patch(f"{API}/patients/{pid}", json=update, headers=auth_headers(salesman["token"]), timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["name"] == "TEST Patient One Updated"
        assert data["age"] == 46

        g = requests.get(f"{API}/patients/{pid}", headers=auth_headers(salesman["token"]), timeout=20).json()
        assert g["name"] == "TEST Patient One Updated"
        assert g["medical_condition"] == "Diabetes Type 2"

    def test_salesman_cannot_update_other_patient(self, salesman2, salesman):
        pid = salesman["patient_id"]
        r = requests.patch(
            f"{API}/patients/{pid}",
            json={"name": "Hacked", "city": "X"},
            headers=auth_headers(salesman2["token"]),
            timeout=20,
        )
        assert r.status_code == 403

    def test_get_nonexistent_patient_404(self, admin_token):
        r = requests.get(f"{API}/patients/nonexistent-id-xyz", headers=auth_headers(admin_token), timeout=20)
        assert r.status_code == 404

    def test_salesman_cannot_delete_other_patient(self, salesman2, salesman):
        pid = salesman["patient_id"]
        r = requests.delete(f"{API}/patients/{pid}", headers=auth_headers(salesman2["token"]), timeout=20)
        assert r.status_code == 403

    def test_delete_patient_and_verify(self, salesman2):
        pid = salesman2["patient_id"]
        r = requests.delete(f"{API}/patients/{pid}", headers=auth_headers(salesman2["token"]), timeout=20)
        assert r.status_code == 200
        g = requests.get(f"{API}/patients/{pid}", headers=auth_headers(salesman2["token"]), timeout=20)
        assert g.status_code == 404


# ---------- Stats / Users / CSV ----------
class TestStatsUsersCSV:
    def test_stats_admin(self, admin_token):
        r = requests.get(f"{API}/stats", headers=auth_headers(admin_token), timeout=20)
        assert r.status_code == 200
        d = r.json()
        for k in ("total_records", "cities_covered", "top_cities", "total_salesmen", "salesman_performance"):
            assert k in d, f"missing {k}"
        assert isinstance(d["top_cities"], list)
        assert isinstance(d["salesman_performance"], list)

    def test_stats_salesman(self, salesman):
        r = requests.get(f"{API}/stats", headers=auth_headers(salesman["token"]), timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert "total_records" in d and "cities_covered" in d and "top_cities" in d
        # salesman should NOT receive admin-only fields
        assert "total_salesmen" not in d
        assert "salesman_performance" not in d

    def test_users_admin_only(self, admin_token, salesman):
        r1 = requests.get(f"{API}/users", headers=auth_headers(admin_token), timeout=20)
        assert r1.status_code == 200
        users = r1.json()
        assert isinstance(users, list) and len(users) >= 1
        for u in users:
            assert "password_hash" not in u
            assert "_id" not in u

        r2 = requests.get(f"{API}/users", headers=auth_headers(salesman["token"]), timeout=20)
        assert r2.status_code == 403

    def test_export_csv_admin(self, admin_token):
        r = requests.get(f"{API}/patients/export/csv", headers=auth_headers(admin_token), timeout=20)
        assert r.status_code == 200, r.text
        ct = r.headers.get("content-type", "")
        assert "text/csv" in ct
        body = r.text
        assert "id,name,age,gender" in body.split("\n")[0]

    def test_export_csv_salesman(self, salesman):
        r = requests.get(f"{API}/patients/export/csv", headers=auth_headers(salesman["token"]), timeout=20)
        assert r.status_code == 200
        # salesman csv only their rows
        lines = [l for l in r.text.strip().split("\n") if l]
        # header + at least 1 row (their patient)
        assert len(lines) >= 2


# ---------- Cleanup ----------
@pytest.fixture(scope="session", autouse=True)
def _cleanup(admin_token, salesman):
    yield
    try:
        # Delete remaining test patient
        if "patient_id" in salesman:
            requests.delete(
                f"{API}/patients/{salesman['patient_id']}",
                headers=auth_headers(admin_token),
                timeout=10,
            )
    except Exception:
        pass
