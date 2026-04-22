"""
Backend API test suite for كحيلان للمشاوير (Drivers community app).
Covers: auth, profile, rides CRUD, bookings, chat, auth guards.
"""
import time
import random
import pytest
import requests

pytestmark = pytest.mark.filterwarnings("ignore")


def _unique_phone():
    # Saudi format, unique per run
    return f"+9665{int(time.time()*1000) % 10_000_000:07d}{random.randint(10,99)}"


# ---------- Fixtures ----------
@pytest.fixture(scope="module")
def urls(base_url):
    return {
        "send_otp": f"{base_url}/api/auth/send-otp",
        "verify_otp": f"{base_url}/api/auth/verify-otp",
        "me": f"{base_url}/api/auth/me",
        "profile": f"{base_url}/api/auth/profile",
        "rides": f"{base_url}/api/rides",
        "rides_my": f"{base_url}/api/rides/my",
        "rides_booked": f"{base_url}/api/rides/booked",
        "chat": f"{base_url}/api/chat/messages",
        "root": f"{base_url}/api/",
    }


def _login(urls, phone, name=None, car_model=None, car_plate=None):
    """Helper: send OTP + verify + optionally complete profile. Returns (token, user)."""
    r = requests.post(urls["send_otp"], json={"phone": phone})
    assert r.status_code == 200, r.text
    r = requests.post(urls["verify_otp"], json={"phone": phone, "otp": "123456"})
    assert r.status_code == 200, r.text
    data = r.json()
    token = data["token"]
    user = data["user"]
    if name:
        r = requests.put(
            urls["profile"],
            json={"name": name, "car_model": car_model, "car_plate": car_plate},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 200, r.text
        user = r.json()
    return token, user


@pytest.fixture(scope="module")
def driver_a(urls):
    phone = _unique_phone()
    token, user = _login(urls, phone, "TEST_DriverA", "Toyota Camry", "TEST-AAA-111")
    return {"phone": phone, "token": token, "user": user}


@pytest.fixture(scope="module")
def driver_b(urls):
    phone = _unique_phone()
    token, user = _login(urls, phone, "TEST_DriverB", "Hyundai Sonata", "TEST-BBB-222")
    return {"phone": phone, "token": token, "user": user}


# ---------- Health ----------
class TestHealth:
    def test_root(self, urls):
        r = requests.get(urls["root"])
        assert r.status_code == 200
        assert r.json().get("ok") is True


# ---------- Auth ----------
class TestAuth:
    def test_send_otp_ok(self, urls):
        phone = _unique_phone()
        r = requests.post(urls["send_otp"], json={"phone": phone})
        assert r.status_code == 200
        j = r.json()
        assert j.get("ok") is True
        assert "message" in j

    def test_send_otp_bad_phone(self, urls):
        r = requests.post(urls["send_otp"], json={"phone": "123"})
        assert r.status_code == 400

    def test_verify_otp_success_returns_jwt_and_user(self, urls):
        phone = _unique_phone()
        requests.post(urls["send_otp"], json={"phone": phone})
        r = requests.post(urls["verify_otp"], json={"phone": phone, "otp": "123456"})
        assert r.status_code == 200
        data = r.json()
        assert "token" in data and isinstance(data["token"], str) and len(data["token"]) > 20
        assert "user" in data
        user = data["user"]
        assert user["phone"] == phone
        assert user["profile_completed"] is False
        assert "id" in user
        # should NOT contain _id
        assert "_id" not in user

    def test_verify_otp_wrong_code_returns_400(self, urls):
        phone = _unique_phone()
        requests.post(urls["send_otp"], json={"phone": phone})
        r = requests.post(urls["verify_otp"], json={"phone": phone, "otp": "000000"})
        assert r.status_code == 400

    def test_me_returns_user(self, urls, driver_a):
        r = requests.get(
            urls["me"], headers={"Authorization": f"Bearer {driver_a['token']}"}
        )
        assert r.status_code == 200
        j = r.json()
        assert j["phone"] == driver_a["phone"]
        assert j["profile_completed"] is True
        assert j["name"] == "TEST_DriverA"

    def test_me_without_token_is_401(self, urls):
        r = requests.get(urls["me"])
        assert r.status_code == 401

    def test_profile_update_sets_completed(self, urls):
        phone = _unique_phone()
        requests.post(urls["send_otp"], json={"phone": phone})
        token = requests.post(
            urls["verify_otp"], json={"phone": phone, "otp": "123456"}
        ).json()["token"]
        r = requests.put(
            urls["profile"],
            json={"name": "TEST_X", "car_model": "Kia", "car_plate": "TEST-ZZZ"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 200
        j = r.json()
        assert j["name"] == "TEST_X"
        assert j["car_model"] == "Kia"
        assert j["car_plate"] == "TEST-ZZZ"
        assert j["profile_completed"] is True

        # GET /me to verify persisted
        r2 = requests.get(urls["me"], headers={"Authorization": f"Bearer {token}"})
        assert r2.status_code == 200
        assert r2.json()["profile_completed"] is True


# ---------- Rides ----------
class TestRides:
    def test_create_ride_requires_profile(self, urls):
        phone = _unique_phone()
        requests.post(urls["send_otp"], json={"phone": phone})
        token = requests.post(
            urls["verify_otp"], json={"phone": phone, "otp": "123456"}
        ).json()["token"]
        # No profile yet -> should 400
        r = requests.post(
            urls["rides"],
            json={
                "from_address": "TEST_Riyadh",
                "to_address": "TEST_Jeddah",
                "depart_at": "Tomorrow 9AM",
                "seats": 3,
                "price": 100,
                "notes": "",
            },
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 400

    def test_create_list_my_ride(self, urls, driver_a):
        payload = {
            "from_address": "TEST_Dammam",
            "to_address": "TEST_Riyadh",
            "depart_at": "Friday 3PM",
            "seats": 3,
            "price": 150,
            "notes": "AC",
        }
        r = requests.post(
            urls["rides"],
            json=payload,
            headers={"Authorization": f"Bearer {driver_a['token']}"},
        )
        assert r.status_code == 200, r.text
        ride = r.json()
        assert ride["from_address"] == payload["from_address"]
        assert ride["driver_id"] == driver_a["user"]["id"]
        assert ride["driver_name"] == "TEST_DriverA"
        assert ride["bookings"] == []
        assert "_id" not in ride
        driver_a["ride_id"] = ride["id"]

        # list all - should include this ride
        r = requests.get(
            urls["rides"], headers={"Authorization": f"Bearer {driver_a['token']}"}
        )
        assert r.status_code == 200
        assert any(x["id"] == ride["id"] for x in r.json())

        # my rides
        r = requests.get(
            urls["rides_my"], headers={"Authorization": f"Bearer {driver_a['token']}"}
        )
        assert r.status_code == 200
        assert any(x["id"] == ride["id"] for x in r.json())

    def test_book_ride_flow(self, urls, driver_a, driver_b):
        # Ensure driver_a has a ride
        if "ride_id" not in driver_a:
            r = requests.post(
                urls["rides"],
                json={
                    "from_address": "TEST_FROM",
                    "to_address": "TEST_TO",
                    "depart_at": "Now",
                    "seats": 2,
                    "price": 50,
                },
                headers={"Authorization": f"Bearer {driver_a['token']}"},
            )
            driver_a["ride_id"] = r.json()["id"]
        ride_id = driver_a["ride_id"]

        # driver_a cannot book own ride
        r = requests.post(
            f"{urls['rides']}/{ride_id}/book",
            headers={"Authorization": f"Bearer {driver_a['token']}"},
        )
        assert r.status_code == 400

        # driver_b can book
        r = requests.post(
            f"{urls['rides']}/{ride_id}/book",
            headers={"Authorization": f"Bearer {driver_b['token']}"},
        )
        assert r.status_code == 200, r.text
        assert driver_b["user"]["id"] in r.json()["bookings"]

        # driver_b cannot book twice
        r = requests.post(
            f"{urls['rides']}/{ride_id}/book",
            headers={"Authorization": f"Bearer {driver_b['token']}"},
        )
        assert r.status_code == 400

        # booked list for driver_b contains the ride
        r = requests.get(
            urls["rides_booked"],
            headers={"Authorization": f"Bearer {driver_b['token']}"},
        )
        assert r.status_code == 200
        assert any(x["id"] == ride_id for x in r.json())

    def test_seat_limit(self, urls, driver_a, driver_b):
        # Create a 1-seat ride by driver_a
        r = requests.post(
            urls["rides"],
            json={
                "from_address": "TEST_SeatFrom",
                "to_address": "TEST_SeatTo",
                "depart_at": "Soon",
                "seats": 1,
                "price": 10,
            },
            headers={"Authorization": f"Bearer {driver_a['token']}"},
        )
        ride_id = r.json()["id"]
        # driver_b books and fills it
        r = requests.post(
            f"{urls['rides']}/{ride_id}/book",
            headers={"Authorization": f"Bearer {driver_b['token']}"},
        )
        assert r.status_code == 200
        # Create another user C to try booking
        phone_c = _unique_phone()
        token_c, _ = _login(urls, phone_c, "TEST_C", "Nissan", "TEST-CCC")
        r = requests.post(
            f"{urls['rides']}/{ride_id}/book",
            headers={"Authorization": f"Bearer {token_c}"},
        )
        assert r.status_code == 400

    def test_delete_ride_only_by_driver(self, urls, driver_a, driver_b):
        r = requests.post(
            urls["rides"],
            json={
                "from_address": "TEST_DelFrom",
                "to_address": "TEST_DelTo",
                "depart_at": "Soon",
                "seats": 2,
                "price": 20,
            },
            headers={"Authorization": f"Bearer {driver_a['token']}"},
        )
        ride_id = r.json()["id"]

        # driver_b tries to delete -> 403
        r = requests.delete(
            f"{urls['rides']}/{ride_id}",
            headers={"Authorization": f"Bearer {driver_b['token']}"},
        )
        assert r.status_code == 403

        # driver_a deletes -> 200
        r = requests.delete(
            f"{urls['rides']}/{ride_id}",
            headers={"Authorization": f"Bearer {driver_a['token']}"},
        )
        assert r.status_code == 200

        # verify gone: book should 404
        r = requests.post(
            f"{urls['rides']}/{ride_id}/book",
            headers={"Authorization": f"Bearer {driver_b['token']}"},
        )
        assert r.status_code == 404


# ---------- Chat ----------
class TestChat:
    def test_send_and_list_messages(self, urls, driver_a, driver_b):
        txt_a = f"TEST_msg_a_{int(time.time())}"
        txt_b = f"TEST_msg_b_{int(time.time())}"
        r = requests.post(
            urls["chat"],
            json={"text": txt_a},
            headers={"Authorization": f"Bearer {driver_a['token']}"},
        )
        assert r.status_code == 200, r.text
        msg_a = r.json()
        assert msg_a["text"] == txt_a
        assert msg_a["user_name"] == "TEST_DriverA"
        assert msg_a["user_id"] == driver_a["user"]["id"]
        assert "_id" not in msg_a

        r = requests.post(
            urls["chat"],
            json={"text": txt_b},
            headers={"Authorization": f"Bearer {driver_b['token']}"},
        )
        assert r.status_code == 200
        msg_b = r.json()

        # list
        r = requests.get(
            urls["chat"], headers={"Authorization": f"Bearer {driver_a['token']}"}
        )
        assert r.status_code == 200
        msgs = r.json()
        texts = [m["text"] for m in msgs]
        assert txt_a in texts
        assert txt_b in texts
        # chronological (oldest -> newest); our TEST msgs should be in order
        idx_a = texts.index(txt_a)
        idx_b = texts.index(txt_b)
        assert idx_a < idx_b

    def test_empty_message_rejected(self, urls, driver_a):
        r = requests.post(
            urls["chat"],
            json={"text": "   "},
            headers={"Authorization": f"Bearer {driver_a['token']}"},
        )
        assert r.status_code == 400


# ---------- Auth guards ----------
class TestAuthGuards:
    @pytest.mark.parametrize(
        "method,path",
        [
            ("get", "/api/auth/me"),
            ("put", "/api/auth/profile"),
            ("get", "/api/rides"),
            ("post", "/api/rides"),
            ("get", "/api/rides/my"),
            ("get", "/api/rides/booked"),
            ("get", "/api/chat/messages"),
            ("post", "/api/chat/messages"),
        ],
    )
    def test_protected_without_token(self, base_url, method, path):
        r = requests.request(method, f"{base_url}{path}", json={})
        assert r.status_code == 401, f"{method} {path} => {r.status_code}"
