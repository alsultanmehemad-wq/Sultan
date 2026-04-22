"""
Backend tests for WhatsApp-style private 1-to-1 chat endpoints.

Covers 7 new endpoints:
  GET  /api/chat/drivers
  GET  /api/chat/conversations
  POST /api/chat/conversations
  GET  /api/chat/conversations/{id}/messages
  POST /api/chat/conversations/{id}/messages  (text/image/voice)
  POST /api/chat/conversations/{id}/read
  POST /api/chat/conversations/{id}/typing
  GET  /api/chat/conversations/{id}/typing
"""
import time
import random
import pytest
import requests

# --- helpers (self-contained to avoid cross-file fixture coupling) ---
def _unique_phone():
    return f"+9665{int(time.time()*1000) % 10_000_000:07d}{random.randint(10,99)}"


def _login_full(base_url, name, model, plate):
    """Create a user with completed profile. Returns dict(token,user,phone)."""
    phone = _unique_phone()
    r = requests.post(f"{base_url}/api/auth/send-otp", json={"phone": phone})
    assert r.status_code == 200, r.text
    r = requests.post(f"{base_url}/api/auth/verify-otp", json={"phone": phone, "otp": "123456"})
    assert r.status_code == 200, r.text
    token = r.json()["token"]
    r = requests.put(
        f"{base_url}/api/auth/profile",
        json={"name": name, "car_model": model, "car_plate": plate},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert r.status_code == 200, r.text
    user = r.json()
    return {"token": token, "user": user, "phone": phone}


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


# --- module-scoped users ---
@pytest.fixture(scope="module")
def user_a(base_url):
    return _login_full(base_url, "TEST_PCA", "Toyota", "TEST-PCA-1")


@pytest.fixture(scope="module")
def user_b(base_url):
    return _login_full(base_url, "TEST_PCB", "Hyundai", "TEST-PCB-2")


@pytest.fixture(scope="module")
def user_c_incomplete(base_url):
    """User without completed profile -> must NOT show in /chat/drivers."""
    phone = _unique_phone()
    requests.post(f"{base_url}/api/auth/send-otp", json={"phone": phone})
    r = requests.post(f"{base_url}/api/auth/verify-otp", json={"phone": phone, "otp": "123456"})
    return {"token": r.json()["token"], "user": r.json()["user"], "phone": phone}


# ---------- Drivers list ----------
class TestDriversList:
    def test_requires_auth(self, base_url):
        r = requests.get(f"{base_url}/api/chat/drivers")
        assert r.status_code == 401

    def test_excludes_self_includes_other_completed(self, base_url, user_a, user_b):
        r = requests.get(f"{base_url}/api/chat/drivers", headers=_auth(user_a["token"]))
        assert r.status_code == 200
        drivers = r.json()
        ids = [d["id"] for d in drivers]
        assert user_a["user"]["id"] not in ids, "self should be excluded"
        assert user_b["user"]["id"] in ids, "other completed driver should be present"
        # no _id leakage
        for d in drivers:
            assert "_id" not in d
            assert "name" in d and "phone" in d

    def test_excludes_incomplete_profile(self, base_url, user_a, user_c_incomplete):
        r = requests.get(f"{base_url}/api/chat/drivers", headers=_auth(user_a["token"]))
        assert r.status_code == 200
        ids = [d["id"] for d in r.json()]
        assert user_c_incomplete["user"]["id"] not in ids


# ---------- Conversations ----------
class TestConversationOpen:
    def test_requires_auth(self, base_url):
        r = requests.post(f"{base_url}/api/chat/conversations", json={"other_user_id": "x"})
        assert r.status_code == 401

    def test_self_conversation_rejected(self, base_url, user_a):
        r = requests.post(
            f"{base_url}/api/chat/conversations",
            json={"other_user_id": user_a["user"]["id"]},
            headers=_auth(user_a["token"]),
        )
        assert r.status_code == 400

    def test_open_and_idempotent(self, base_url, user_a, user_b):
        r1 = requests.post(
            f"{base_url}/api/chat/conversations",
            json={"other_user_id": user_b["user"]["id"]},
            headers=_auth(user_a["token"]),
        )
        assert r1.status_code == 200, r1.text
        c1 = r1.json()
        assert c1["id"]
        assert user_a["user"]["id"] in c1["participants"]
        assert user_b["user"]["id"] in c1["participants"]
        assert c1["other"]["id"] == user_b["user"]["id"]
        assert c1["unread"] == 0
        assert "_id" not in c1
        # Call again -> same conversation id
        r2 = requests.post(
            f"{base_url}/api/chat/conversations",
            json={"other_user_id": user_b["user"]["id"]},
            headers=_auth(user_a["token"]),
        )
        assert r2.status_code == 200
        assert r2.json()["id"] == c1["id"]
        # User B opening with A also returns same conv
        r3 = requests.post(
            f"{base_url}/api/chat/conversations",
            json={"other_user_id": user_a["user"]["id"]},
            headers=_auth(user_b["token"]),
        )
        assert r3.status_code == 200
        assert r3.json()["id"] == c1["id"]
        # Store for later classes
        pytest._conv_id = c1["id"]


class TestConversationList:
    def test_requires_auth(self, base_url):
        r = requests.get(f"{base_url}/api/chat/conversations")
        assert r.status_code == 401

    def test_list_contains_opened_conv(self, base_url, user_a, user_b):
        conv_id = getattr(pytest, "_conv_id", None)
        assert conv_id, "conv not created by previous test"
        r = requests.get(f"{base_url}/api/chat/conversations", headers=_auth(user_a["token"]))
        assert r.status_code == 200
        convs = r.json()
        found = [c for c in convs if c["id"] == conv_id]
        assert len(found) == 1
        c = found[0]
        assert c["other"]["id"] == user_b["user"]["id"]
        assert "unread" in c
        assert "last_message_at" in c


# ---------- Messaging ----------
class TestPrivateMessaging:
    def test_send_requires_auth(self, base_url):
        r = requests.post(f"{base_url}/api/chat/conversations/xxx/messages",
                          json={"type": "text", "content": "hi"})
        assert r.status_code == 401

    def test_list_requires_auth(self, base_url):
        r = requests.get(f"{base_url}/api/chat/conversations/xxx/messages")
        assert r.status_code == 401

    def test_non_participant_cannot_read(self, base_url, user_c_incomplete):
        conv_id = pytest._conv_id
        r = requests.get(f"{base_url}/api/chat/conversations/{conv_id}/messages",
                         headers=_auth(user_c_incomplete["token"]))
        assert r.status_code == 404

    def test_send_text_and_list(self, base_url, user_a, user_b):
        conv_id = pytest._conv_id
        txt = f"TEST_pm_{int(time.time()*1000)}"
        r = requests.post(
            f"{base_url}/api/chat/conversations/{conv_id}/messages",
            json={"type": "text", "content": txt},
            headers=_auth(user_a["token"]),
        )
        assert r.status_code == 200, r.text
        m = r.json()
        assert m["type"] == "text"
        assert m["content"] == txt
        assert m["sender_id"] == user_a["user"]["id"]
        assert user_a["user"]["id"] in m["read_by"]
        assert "_id" not in m

        # Other participant can read -> message appears
        r = requests.get(f"{base_url}/api/chat/conversations/{conv_id}/messages",
                         headers=_auth(user_b["token"]))
        assert r.status_code == 200
        msgs = r.json()
        assert any(x["id"] == m["id"] and x["content"] == txt for x in msgs)
        # chronological
        ts = [x["created_at"] for x in msgs]
        assert ts == sorted(ts)

        # Conversation preview updated + unread=1 for B
        r = requests.get(f"{base_url}/api/chat/conversations", headers=_auth(user_b["token"]))
        convs = [c for c in r.json() if c["id"] == conv_id]
        assert convs and convs[0]["last_message"] == txt
        assert convs[0]["last_sender_id"] == user_a["user"]["id"]
        assert convs[0]["unread"] >= 1

    def test_empty_text_rejected(self, base_url, user_a):
        conv_id = pytest._conv_id
        r = requests.post(
            f"{base_url}/api/chat/conversations/{conv_id}/messages",
            json={"type": "text", "content": "   "},
            headers=_auth(user_a["token"]),
        )
        assert r.status_code == 400

    def test_invalid_type_rejected(self, base_url, user_a):
        conv_id = pytest._conv_id
        r = requests.post(
            f"{base_url}/api/chat/conversations/{conv_id}/messages",
            json={"type": "file", "content": "x"},
            headers=_auth(user_a["token"]),
        )
        assert r.status_code == 400

    def test_image_without_media_rejected(self, base_url, user_a):
        conv_id = pytest._conv_id
        r = requests.post(
            f"{base_url}/api/chat/conversations/{conv_id}/messages",
            json={"type": "image"},
            headers=_auth(user_a["token"]),
        )
        assert r.status_code == 400

    def test_voice_without_media_rejected(self, base_url, user_a):
        conv_id = pytest._conv_id
        r = requests.post(
            f"{base_url}/api/chat/conversations/{conv_id}/messages",
            json={"type": "voice"},
            headers=_auth(user_a["token"]),
        )
        assert r.status_code == 400

    def test_image_accepted_with_base64(self, base_url, user_a):
        conv_id = pytest._conv_id
        b64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO9VYwAAAAAASUVORK5CYII="
        r = requests.post(
            f"{base_url}/api/chat/conversations/{conv_id}/messages",
            json={"type": "image", "media_base64": b64},
            headers=_auth(user_a["token"]),
        )
        assert r.status_code == 200, r.text
        m = r.json()
        assert m["type"] == "image"
        assert m["media_base64"] == b64
        assert m["content"]  # label set server-side

    def test_voice_accepted_with_base64_and_duration(self, base_url, user_a):
        conv_id = pytest._conv_id
        b64 = "data:audio/m4a;base64,AAAA"
        r = requests.post(
            f"{base_url}/api/chat/conversations/{conv_id}/messages",
            json={"type": "voice", "media_base64": b64, "duration_ms": 1800},
            headers=_auth(user_a["token"]),
        )
        assert r.status_code == 200
        m = r.json()
        assert m["type"] == "voice"
        assert m["duration_ms"] == 1800


# ---------- Read receipts ----------
class TestReadReceipts:
    def test_read_requires_auth(self, base_url):
        r = requests.post(f"{base_url}/api/chat/conversations/xxx/read")
        assert r.status_code == 401

    def test_non_participant_cannot_mark_read(self, base_url, user_c_incomplete):
        conv_id = pytest._conv_id
        r = requests.post(f"{base_url}/api/chat/conversations/{conv_id}/read",
                          headers=_auth(user_c_incomplete["token"]))
        assert r.status_code == 404

    def test_mark_read_reduces_unread(self, base_url, user_a, user_b):
        conv_id = pytest._conv_id
        # B marks conv as read
        r = requests.post(f"{base_url}/api/chat/conversations/{conv_id}/read",
                          headers=_auth(user_b["token"]))
        assert r.status_code == 200
        # Now unread for B should be 0
        r = requests.get(f"{base_url}/api/chat/conversations", headers=_auth(user_b["token"]))
        convs = [c for c in r.json() if c["id"] == conv_id]
        assert convs and convs[0]["unread"] == 0
        # And A should see read_by containing B on their sent messages
        r = requests.get(f"{base_url}/api/chat/conversations/{conv_id}/messages",
                         headers=_auth(user_a["token"]))
        msgs = r.json()
        mine = [m for m in msgs if m["sender_id"] == user_a["user"]["id"]]
        assert any(user_b["user"]["id"] in m.get("read_by", []) for m in mine)


# ---------- Typing indicator ----------
class TestTyping:
    def test_typing_get_requires_auth(self, base_url):
        r = requests.get(f"{base_url}/api/chat/conversations/xxx/typing")
        assert r.status_code == 401

    def test_typing_post_requires_auth(self, base_url):
        r = requests.post(f"{base_url}/api/chat/conversations/xxx/typing")
        assert r.status_code == 401

    def test_non_participant_typing_404(self, base_url, user_c_incomplete):
        conv_id = pytest._conv_id
        r = requests.get(f"{base_url}/api/chat/conversations/{conv_id}/typing",
                         headers=_auth(user_c_incomplete["token"]))
        assert r.status_code == 404

    def test_typing_signal_flow(self, base_url, user_a, user_b):
        conv_id = pytest._conv_id
        # A sets typing
        r = requests.post(f"{base_url}/api/chat/conversations/{conv_id}/typing",
                          headers=_auth(user_a["token"]))
        assert r.status_code == 200
        # B observes typing=True
        r = requests.get(f"{base_url}/api/chat/conversations/{conv_id}/typing",
                         headers=_auth(user_b["token"]))
        assert r.status_code == 200
        assert r.json()["typing"] is True
        # A should NOT see their own typing
        r = requests.get(f"{base_url}/api/chat/conversations/{conv_id}/typing",
                         headers=_auth(user_a["token"]))
        assert r.json()["typing"] is False
        # After 5s the signal expires -> sleep >5s
        time.sleep(5.5)
        r = requests.get(f"{base_url}/api/chat/conversations/{conv_id}/typing",
                         headers=_auth(user_b["token"]))
        assert r.json()["typing"] is False


# ---------- Combined 401 guard matrix for all 7 endpoints ----------
class TestChatAuthGuards:
    @pytest.mark.parametrize("method,path", [
        ("get",  "/api/chat/drivers"),
        ("get",  "/api/chat/conversations"),
        ("post", "/api/chat/conversations"),
        ("get",  "/api/chat/conversations/xyz/messages"),
        ("post", "/api/chat/conversations/xyz/messages"),
        ("post", "/api/chat/conversations/xyz/read"),
        ("post", "/api/chat/conversations/xyz/typing"),
        ("get",  "/api/chat/conversations/xyz/typing"),
    ])
    def test_requires_bearer(self, base_url, method, path):
        r = requests.request(method, f"{base_url}{path}", json={})
        assert r.status_code == 401, f"{method} {path} -> {r.status_code}"
