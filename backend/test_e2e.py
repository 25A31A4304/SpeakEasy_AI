import os
import sys
from fastapi.testclient import TestClient

# Use a fresh temporary test DB so dev DB stays clean
TEST_DB = os.path.join(os.path.dirname(__file__), "test_speakeasy.db")
if os.path.exists(TEST_DB):
    os.remove(TEST_DB)

import app.database as db_mod
db_mod.DB_PATH = TEST_DB

from app.main import app


def run_tests():
    with TestClient(app) as client:
        # 1. Health & Public Doctors Directory
        r = client.get("/api/health")
        assert r.status_code == 200 and r.json()["status"] == "ok", r.text
        r = client.get("/api/doctors/public")
        assert r.status_code == 200 and len(r.json()["doctors"]) >= 2, r.text

        # 2. Patient login
        r = client.post("/api/auth/login", json={"username": "patient1", "password": "patient123"})
        assert r.status_code == 200, r.text
        pat_data = r.json()
        pat_token = pat_data["token"]
        assert pat_data["user"]["id"] == "pat-lakshmi"
        assert pat_data["user"]["preferred_language"] == "te"
        pat_headers = {"Authorization": f"Bearer {pat_token}"}

        # 3. Privacy check: patient1 cannot view patient2's messages or profile
        r = client.get("/api/messages/pat-ramesh", headers=pat_headers)
        assert r.status_code == 403, f"Expected 403 privacy block, got {r.status_code}"
        r = client.get("/api/patients", headers=pat_headers)
        assert r.status_code == 403, f"Expected 403 patient list block, got {r.status_code}"

        # 4. Patient sends "I AM IN PAIN" in Telugu
        r = client.post(
            "/api/messages",
            headers=pat_headers,
            json={
                "patient_id": "pat-lakshmi",
                "card_id": "pain",
                "message_type": "card",
                "text_en": "I AM IN PAIN",
                "text_te": "నాకు నొప్పిగా ఉంది.",
                "text_hi": "मुझे दर्द हो रहा है।",
                "source_language": "te",
                "client_offline_id": "offline-test-123",
            },
        )
        assert r.status_code == 200, r.text
        pain_msg_id = r.json()["message"]["id"]

        # 5. Offline retry deduplication
        r = client.post(
            "/api/messages",
            headers=pat_headers,
            json={
                "patient_id": "pat-lakshmi",
                "card_id": "pain",
                "message_type": "card",
                "text_en": "I AM IN PAIN",
                "text_te": "నాకు నొప్పిగా ఉంది.",
                "text_hi": "मुझे दर्द हो रहा है।",
                "source_language": "te",
                "client_offline_id": "offline-test-123",
            },
        )
        assert r.status_code == 200 and r.json().get("deduplicated") is True

        # 6. Doctor login & dashboard check
        r = client.post("/api/auth/login", json={"username": "doctor1", "password": "doctor123"})
        assert r.status_code == 200, r.text
        doc_token = r.json()["token"]
        doc_headers = {"Authorization": f"Bearer {doc_token}"}

        r = client.get("/api/patients", headers=doc_headers)
        assert r.status_code == 200
        lakshmi = [p for p in r.json()["patients"] if p["id"] == "pat-lakshmi"][0]
        assert lakshmi["unreviewed_count"] >= 1

        # 7. Doctor marks message reviewed & sends reply
        r = client.patch(
            f"/api/messages/{pain_msg_id}/status",
            headers=doc_headers,
            json={"status": "reviewed"},
        )
        assert r.status_code == 200 and r.json()["message"]["status"] == "reviewed"

        r = client.post(
            "/api/messages",
            headers=doc_headers,
            json={
                "patient_id": "pat-lakshmi",
                "message_type": "text",
                "text_en": "Please take rest and stay calm. I have reviewed your message.",
                "source_language": "en",
            },
        )
        assert r.status_code == 200, r.text
        doc_reply = r.json()["message"]
        assert doc_reply["text_te"] != "", "Expected Telugu translation for doctor reply"

        # 8. Patient receives reply in Telugu
        r = client.get("/api/messages/pat-lakshmi", headers=pat_headers)
        assert r.status_code == 200
        msgs = r.json()["messages"]
        assert any(m["id"] == doc_reply["id"] and m["text_te"] for m in msgs)

        # 9. Caregiver login & custom card creation
        r = client.post("/api/auth/login", json={"username": "caregiver1", "password": "caregiver123"})
        assert r.status_code == 200
        cg_headers = {"Authorization": f"Bearer {r.json()['token']}"}
        r = client.post(
            "/api/patients/pat-lakshmi/custom-cards",
            headers=cg_headers,
            json={"label_en": "Please open the window", "icon_name": "MessageSquareHeart"},
        )
        assert r.status_code == 200
        new_card_id = r.json()["card"]["id"]
        r = client.delete(f"/api/patients/pat-lakshmi/custom-cards/{new_card_id}", headers=cg_headers)
        assert r.status_code == 200

        # 10. Emergency mode with location_shared=False
        r = client.post(
            "/api/emergencies",
            headers=pat_headers,
            json={"patient_id": "pat-lakshmi", "location_shared": False},
        )
        assert r.status_code == 200
        em_data = r.json()
        assert em_data["emergency"]["location_shared"] is False
        assert "108" in em_data["disclaimer"]

        # 11. Independent Mode profile config & Inactivity Check-In (non-emergency)
        r = client.put(
            "/api/patients/pat-lakshmi/profile",
            headers=cg_headers,
            json={
                "independent_mode_default": True,
                "access_method": "combined",
                "scan_interval_ms": 1800,
                "dwell_time_ms": 1200,
                "eye_sensitivity": 4.2,
                "head_sensitivity": 3.4,
                "voice_control_enabled": True,
                "inactivity_checkin_minutes": 3,
                "escalation_plan": "notify_doctor_and_caregiver",
                "escalation_wait_seconds": 45,
            },
        )
        assert r.status_code == 200, r.text
        prof = r.json()["profile"]
        assert prof["independent_mode_default"] is True
        assert prof["access_method"] == "combined"
        assert prof["eye_sensitivity"] == 4.2
        assert prof["head_sensitivity"] == 3.4
        assert prof["voice_control_enabled"] is True
        assert prof["escalation_plan"] == "notify_doctor_and_caregiver"

        # Doctor authorization check: doctor1 cannot read pat-kiran (assigned to doc-meera)
        r = client.get("/api/messages/pat-kiran", headers=doc_headers)
        assert r.status_code == 403, f"Expected 403 for unauthorized doctor, got {r.status_code}"
        r = client.post("/api/auth/login", json={"username": "doctor2", "password": "doctor123"})
        assert r.status_code == 200
        doc2_headers = {"Authorization": f"Bearer {r.json()['token']}"}
        r = client.get("/api/messages/pat-kiran", headers=doc2_headers)
        assert r.status_code == 200

        # Real non-demo patient registration onboarding
        r = client.post(
            "/api/auth/register",
            json={
                "username": "real_patient_test",
                "password": "password123",
                "full_name": "Padma Test",
                "role": "patient",
                "preferred_language": "te",
                "access_method": "eye",
                "is_demo": False,
            },
        )
        assert r.status_code == 200, r.text
        assert r.json()["user"]["is_demo"] is False
        assert r.json()["profile"]["access_method"] == "eye"

        # Check-in ok & escalated_checkin (must NOT create emergency)
        r = client.post(
            "/api/checkins",
            headers=pat_headers,
            json={"patient_id": "pat-lakshmi", "status": "ok", "response_method": "switch"},
        )
        assert r.status_code == 200 and r.json()["checkin"]["status"] == "ok"

        r = client.post(
            "/api/checkins",
            headers=pat_headers,
            json={"patient_id": "pat-lakshmi", "status": "escalated_checkin", "response_method": "none", "note": "Unanswered"},
        )
        assert r.status_code == 200
        ci_id = r.json()["checkin"]["id"]
        assert r.json()["checkin"]["escalation_action"] == "notify_doctor_and_caregiver"

        # Privacy: patient1 cannot read patient2's check-ins
        r = client.get("/api/checkins/pat-ramesh", headers=pat_headers)
        assert r.status_code == 403

        r = client.get("/api/checkins/active/alerts", headers=doc_headers)
        assert r.status_code == 200 and any(c["id"] == ci_id for c in r.json()["checkins"])
        r = client.patch(f"/api/checkins/{ci_id}/resolve", headers=doc_headers)
        assert r.status_code == 200 and r.json()["checkin"]["status"] == "resolved"

        # 12. WebSocket real-time relay check
        with client.websocket_connect(f"/ws/doc-rao?token={doc_token}") as ws_doc:
            with client.websocket_connect(f"/ws/pat-lakshmi?token={pat_token}") as ws_pat:
                r = client.post(
                    "/api/messages",
                    headers=pat_headers,
                    json={
                        "patient_id": "pat-lakshmi",
                        "card_id": "water",
                        "message_type": "card",
                        "text_en": "I NEED WATER",
                        "text_te": "నాకు నీళ్లు కావాలి.",
                        "text_hi": "मुझे पानी चाहिए।",
                        "source_language": "te",
                    },
                )
                assert r.status_code == 200
                ws_event = ws_doc.receive_json()
                assert ws_event["type"] == "new_message"
                assert ws_event["message"]["card_id"] == "water"
                pat_event = ws_pat.receive_json()
                assert pat_event["type"] == "new_message"

    if os.path.exists(TEST_DB):
        os.remove(TEST_DB)
    print("ALL E2E BACKEND & WEBSOCKET TESTS PASSED!")


if __name__ == "__main__":
    run_tests()
