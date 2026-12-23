import json
import uuid
from typing import Optional, List
from fastapi import FastAPI, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .database import get_db, init_db, utc_now, hash_password, verify_password
from .auth import create_token, decode_token, get_current_user, require_roles, get_user_by_id
from .translator import translate_multilingual, synthesize_tts_mp3
from .ws_manager import manager

app = FastAPI(title="SpeakEasy AI API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    init_db()


# ---------- Schemas ----------

class LoginRequest(BaseModel):
    username: str
    password: str


class RegisterRequest(BaseModel):
    username: str
    password: str
    full_name: str
    role: str = "patient"
    preferred_language: str = "te"
    phone: str = ""
    specialty: str = ""
    hospital: str = ""
    age: Optional[int] = 55
    condition_summary: str = ""
    access_method: str = "touch"
    assigned_doctor_id: str = "doc-rao"
    is_demo: bool = False


class ProfileUpdateRequest(BaseModel):
    preferred_language: Optional[str] = None
    full_name: Optional[str] = None
    phone: Optional[str] = None
    age: Optional[int] = None
    condition_summary: Optional[str] = None
    assigned_doctor_id: Optional[str] = None
    assigned_caregiver_id: Optional[str] = None
    button_size: Optional[str] = None
    auto_audio: Optional[bool] = None
    zero_literacy_default: Optional[bool] = None
    independent_mode_default: Optional[bool] = None
    access_method: Optional[str] = None
    scan_interval_ms: Optional[int] = None
    dwell_time_ms: Optional[int] = None
    eye_sensitivity: Optional[float] = None
    head_sensitivity: Optional[float] = None
    voice_control_enabled: Optional[bool] = None
    onboarding_completed: Optional[bool] = None
    inactivity_checkin_minutes: Optional[int] = None
    escalation_plan: Optional[str] = None
    escalation_wait_seconds: Optional[int] = None
    high_contrast: Optional[bool] = None
    enabled_card_ids: Optional[List[str]] = None


class CheckInRequest(BaseModel):
    patient_id: str
    status: str = "ok"
    response_method: str = "touch"
    note: str = ""


class ContactCreateRequest(BaseModel):
    name: str
    relationship: str
    phone: str
    is_emergency: bool = True


class CustomCardRequest(BaseModel):
    category: str = "custom"
    icon_name: str = "MessageSquareHeart"
    image_data: str = ""
    color: str = "teal"
    label_en: str
    label_te: Optional[str] = None
    label_hi: Optional[str] = None
    speech_en: Optional[str] = None
    speech_te: Optional[str] = None
    speech_hi: Optional[str] = None
    is_active: bool = True


class MessageCreateRequest(BaseModel):
    patient_id: str
    doctor_id: Optional[str] = None
    card_id: str = ""
    message_type: str = "card"
    text_en: str = ""
    text_te: str = ""
    text_hi: str = ""
    source_language: str = "en"
    audio_base64: str = ""
    client_offline_id: str = ""


class MessageStatusUpdateRequest(BaseModel):
    status: str


class EmergencyCreateRequest(BaseModel):
    patient_id: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_shared: bool = False
    note: str = ""


class TranslateRequest(BaseModel):
    text: str
    source_lang: str = "en"


class AvailabilityUpdateRequest(BaseModel):
    is_available: bool


# ---------- Helpers ----------

def _assert_patient_access(current_user: dict, patient_id: str):
    """Strict privacy check: patients access only themselves; doctors only assigned patients."""
    role = current_user["role"]
    if role == "patient":
        if current_user["id"] != patient_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Privacy protection: patients cannot access other patients' records.",
            )
    elif role == "doctor":
        with get_db() as conn:
            prof = conn.execute(
                "SELECT assigned_doctor_id FROM patient_profiles WHERE user_id = ?",
                (patient_id,),
            ).fetchone()
            if not prof or prof["assigned_doctor_id"] != current_user["id"]:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Authorization required: doctor is not assigned to this patient.",
                )
    elif role == "caregiver":
        return
    else:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized role.")


def _fetch_patient_bundle(conn, patient_id: str) -> dict:
    user_row = conn.execute(
        """
        SELECT id, username, role, full_name, preferred_language, phone, hospital, is_demo, avatar_color, created_at
        FROM users WHERE id = ? AND role = 'patient'
        """,
        (patient_id,),
    ).fetchone()
    if not user_row:
        raise HTTPException(status_code=404, detail="Patient not found")
    user_dict = dict(user_row)
    user_dict["is_demo"] = bool(user_dict.get("is_demo", 0))
    profile_row = conn.execute(
        "SELECT * FROM patient_profiles WHERE user_id = ?",
        (patient_id,),
    ).fetchone()
    profile = dict(profile_row) if profile_row else {}
    if profile:
        profile["enabled_card_ids"] = json.loads(profile.pop("enabled_card_ids_json", "[]") or "[]")
        profile["auto_audio"] = bool(profile.get("auto_audio", 1))
        profile["zero_literacy_default"] = bool(profile.get("zero_literacy_default", 0))
        profile["independent_mode_default"] = bool(profile.get("independent_mode_default", 0))
        profile["voice_control_enabled"] = bool(profile.get("voice_control_enabled", 0))
        profile["onboarding_completed"] = bool(profile.get("onboarding_completed", 1))
        profile["high_contrast"] = bool(profile.get("high_contrast", 0))

    doctor_info = None
    if profile.get("assigned_doctor_id"):
        d = conn.execute(
            """
            SELECT id, full_name, preferred_language, phone, specialty, hospital, is_available, is_demo, avatar_color
            FROM users WHERE id = ?
            """,
            (profile["assigned_doctor_id"],),
        ).fetchone()
        if d:
            doctor_info = dict(d)
            doctor_info["is_available"] = bool(doctor_info["is_available"])
            doctor_info["is_demo"] = bool(doctor_info.get("is_demo", 0))
            doctor_info["is_online"] = manager.is_online(doctor_info["id"])

    return {
        "user": user_dict,
        "profile": profile,
        "assigned_doctor": doctor_info,
    }


# ---------- Endpoints ----------

@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "SpeakEasy AI Backend",
        "mode": "local-sqlite-realtime-demo",
    }


@app.post("/api/auth/login")
def login(payload: LoginRequest):
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE username = ?",
            (payload.username.strip(),),
        ).fetchone()
        if not row or not verify_password(payload.password, row["password_hash"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password.",
            )
        user_dict = {
            k: row[k]
            for k in (
                "id",
                "username",
                "role",
                "full_name",
                "preferred_language",
                "phone",
                "specialty",
                "hospital",
                "is_available",
                "is_demo",
                "avatar_color",
                "created_at",
            )
        }
        user_dict["is_available"] = bool(user_dict["is_available"])
        user_dict["is_demo"] = bool(user_dict.get("is_demo", 0))
        token = create_token(row["id"], row["role"], row["username"])

        extra = {}
        if row["role"] == "patient":
            extra = _fetch_patient_bundle(conn, row["id"])

        return {"token": token, "user": user_dict, **extra}


@app.post("/api/auth/register")
def register(payload: RegisterRequest):
    if payload.role not in ("patient", "doctor", "caregiver"):
        raise HTTPException(status_code=400, detail="Role must be patient, doctor, or caregiver")
    if payload.preferred_language not in ("te", "en", "hi"):
        raise HTTPException(status_code=400, detail="Language must be te, en, or hi")

    user_id = f"{payload.role[:3]}-{uuid.uuid4().hex[:8]}"
    now = utc_now()
    with get_db() as conn:
        exists = conn.execute("SELECT id FROM users WHERE username = ?", (payload.username.strip(),)).fetchone()
        if exists:
            raise HTTPException(status_code=409, detail="Username already exists")

        conn.execute(
            """
            INSERT INTO users (
                id, username, password_hash, role, full_name, preferred_language,
                phone, specialty, hospital, is_available, is_demo, avatar_color, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                payload.username.strip(),
                hash_password(payload.password),
                payload.role,
                payload.full_name.strip(),
                payload.preferred_language,
                payload.phone,
                payload.specialty,
                payload.hospital,
                1,
                1 if payload.is_demo else 0,
                "#0d9488",
                now,
            ),
        )

        if payload.role == "patient":
            default_cards = [
                "water", "food", "pain", "help", "toilet",
                "sleep", "family", "doctor", "happy", "unwell",
                "medicine", "talk"
            ]
            access_method = (
                payload.access_method
                if payload.access_method in ("touch", "switch", "head", "eye", "combined", "voice")
                else "touch"
            )
            conn.execute(
                """
                INSERT INTO patient_profiles (
                    user_id, age, condition_summary, assigned_doctor_id, assigned_caregiver_id,
                    button_size, auto_audio, zero_literacy_default, access_method,
                    onboarding_completed, high_contrast, enabled_card_ids_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    payload.age or 55,
                    payload.condition_summary or "Assistive communication profile",
                    payload.assigned_doctor_id or "doc-rao",
                    "cg-ravi",
                    "large",
                    1,
                    0,
                    access_method,
                    0,
                    0,
                    json.dumps(default_cards),
                    now,
                ),
            )

        user_dict = get_user_by_id(user_id)
        token = create_token(user_id, payload.role, payload.username.strip())
        extra = _fetch_patient_bundle(conn, user_id) if payload.role == "patient" else {}
        return {"token": token, "user": user_dict, **extra}


@app.get("/api/auth/me")
def me(current_user: dict = Depends(get_current_user)):
    user_copy = dict(current_user)
    user_copy["is_available"] = bool(user_copy.get("is_available", 1))
    with get_db() as conn:
        if current_user["role"] == "patient":
            bundle = _fetch_patient_bundle(conn, current_user["id"])
            return {"user": user_copy, **bundle}
        return {"user": user_copy}


@app.get("/api/doctors/public")
def list_public_doctors():
    """Public non-sensitive doctor directory for Patient Onboarding before login."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT id, full_name, preferred_language, specialty, hospital, is_available, avatar_color
            FROM users WHERE role = 'doctor' ORDER BY full_name
            """
        ).fetchall()
        doctors = []
        for r in rows:
            d = dict(r)
            d["is_available"] = bool(d["is_available"])
            d["is_online"] = manager.is_online(d["id"])
            doctors.append(d)
        return {"doctors": doctors}


@app.get("/api/doctors")
def list_doctors(current_user: dict = Depends(get_current_user)):
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT id, username, full_name, preferred_language, phone, specialty, hospital, is_available, avatar_color
            FROM users WHERE role = 'doctor' ORDER BY full_name
            """
        ).fetchall()
        doctors = []
        for r in rows:
            d = dict(r)
            d["is_available"] = bool(d["is_available"])
            d["is_online"] = manager.is_online(d["id"])
            doctors.append(d)
        return {"doctors": doctors}


@app.put("/api/doctors/availability")
async def update_availability(
    payload: AvailabilityUpdateRequest,
    current_user: dict = Depends(require_roles(["doctor"])),
):
    with get_db() as conn:
        conn.execute(
            "UPDATE users SET is_available = ? WHERE id = ?",
            (1 if payload.is_available else 0, current_user["id"]),
        )
    await manager.broadcast(
        {
            "type": "doctor_availability",
            "doctor_id": current_user["id"],
            "is_available": payload.is_available,
        }
    )
    return {"doctor_id": current_user["id"], "is_available": payload.is_available}


@app.get("/api/patients")
def list_patients(current_user: dict = Depends(require_roles(["doctor", "caregiver"]))):
    with get_db() as conn:
        query = """
            SELECT u.id, u.username, u.full_name, u.preferred_language, u.phone, u.hospital, u.is_demo, u.avatar_color,
                   p.age, p.condition_summary, p.assigned_doctor_id, p.assigned_caregiver_id,
                   p.button_size, p.auto_audio, p.zero_literacy_default, p.independent_mode_default,
                   p.access_method, p.scan_interval_ms, p.dwell_time_ms,
                   p.eye_sensitivity, p.head_sensitivity, p.voice_control_enabled, p.onboarding_completed,
                   p.inactivity_checkin_minutes, p.escalation_plan, p.escalation_wait_seconds,
                   p.high_contrast, p.enabled_card_ids_json
            FROM users u
            LEFT JOIN patient_profiles p ON u.id = p.user_id
            WHERE u.role = 'patient'
        """
        params = []
        if current_user["role"] == "doctor":
            query += " AND p.assigned_doctor_id = ?"
            params.append(current_user["id"])
        query += " ORDER BY u.full_name"

        rows = conn.execute(query, params).fetchall()
        patients = []
        for r in rows:
            item = dict(r)
            item["enabled_card_ids"] = json.loads(item.pop("enabled_card_ids_json", "[]") or "[]")
            item["is_demo"] = bool(item.get("is_demo", 0))
            item["auto_audio"] = bool(item.get("auto_audio", 1))
            item["zero_literacy_default"] = bool(item.get("zero_literacy_default", 0))
            item["independent_mode_default"] = bool(item.get("independent_mode_default", 0))
            item["voice_control_enabled"] = bool(item.get("voice_control_enabled", 0))
            item["onboarding_completed"] = bool(item.get("onboarding_completed", 1))
            item["high_contrast"] = bool(item.get("high_contrast", 0))
            item["is_online"] = manager.is_online(item["id"])
            # Unread / unreviewed count
            unread = conn.execute(
                """
                SELECT COUNT(*) as cnt FROM messages
                WHERE patient_id = ? AND sender_role = 'patient' AND status != 'reviewed'
                """,
                (item["id"],),
            ).fetchone()["cnt"]
            item["unreviewed_count"] = unread
            patients.append(item)
        return {"patients": patients}


@app.get("/api/patients/{patient_id}/profile")
def get_patient_profile(patient_id: str, current_user: dict = Depends(get_current_user)):
    _assert_patient_access(current_user, patient_id)
    with get_db() as conn:
        return _fetch_patient_bundle(conn, patient_id)


@app.put("/api/patients/{patient_id}/profile")
async def update_patient_profile(
    patient_id: str,
    payload: ProfileUpdateRequest,
    current_user: dict = Depends(get_current_user),
):
    _assert_patient_access(current_user, patient_id)
    now = utc_now()
    with get_db() as conn:
        if payload.preferred_language in ("te", "en", "hi"):
            conn.execute(
                "UPDATE users SET preferred_language = ? WHERE id = ?",
                (payload.preferred_language, patient_id),
            )
        if payload.full_name is not None:
            conn.execute("UPDATE users SET full_name = ? WHERE id = ?", (payload.full_name.strip(), patient_id))
        if payload.phone is not None:
            conn.execute("UPDATE users SET phone = ? WHERE id = ?", (payload.phone.strip(), patient_id))

        prof = conn.execute("SELECT * FROM patient_profiles WHERE user_id = ?", (patient_id,)).fetchone()
        if not prof:
            raise HTTPException(status_code=404, detail="Patient profile not found")

        age = payload.age if payload.age is not None else prof["age"]
        condition_summary = (
            payload.condition_summary if payload.condition_summary is not None else prof["condition_summary"]
        )
        assigned_doctor_id = (
            payload.assigned_doctor_id if payload.assigned_doctor_id is not None else prof["assigned_doctor_id"]
        )
        assigned_caregiver_id = (
            payload.assigned_caregiver_id
            if payload.assigned_caregiver_id is not None
            else prof["assigned_caregiver_id"]
        )
        button_size = payload.button_size if payload.button_size in ("standard", "large", "xlarge") else prof["button_size"]
        auto_audio = (1 if payload.auto_audio else 0) if payload.auto_audio is not None else prof["auto_audio"]
        zero_literacy_default = (
            (1 if payload.zero_literacy_default else 0)
            if payload.zero_literacy_default is not None
            else prof["zero_literacy_default"]
        )
        independent_mode_default = (
            (1 if payload.independent_mode_default else 0)
            if payload.independent_mode_default is not None
            else prof["independent_mode_default"]
        )
        access_method = (
            payload.access_method
            if payload.access_method in ("touch", "switch", "head", "eye", "combined", "voice")
            else prof["access_method"]
        )
        scan_interval_ms = (
            max(800, min(6000, payload.scan_interval_ms))
            if payload.scan_interval_ms is not None
            else prof["scan_interval_ms"]
        )
        dwell_time_ms = (
            max(600, min(4000, payload.dwell_time_ms))
            if payload.dwell_time_ms is not None
            else prof["dwell_time_ms"]
        )
        eye_sensitivity = (
            max(1.5, min(6.0, float(payload.eye_sensitivity)))
            if payload.eye_sensitivity is not None
            else prof["eye_sensitivity"]
        )
        head_sensitivity = (
            max(1.5, min(6.0, float(payload.head_sensitivity)))
            if payload.head_sensitivity is not None
            else prof["head_sensitivity"]
        )
        voice_control_enabled = (
            (1 if payload.voice_control_enabled else 0)
            if payload.voice_control_enabled is not None
            else prof["voice_control_enabled"]
        )
        onboarding_completed = (
            (1 if payload.onboarding_completed else 0)
            if payload.onboarding_completed is not None
            else prof["onboarding_completed"]
        )
        inactivity_checkin_minutes = (
            max(1, min(120, payload.inactivity_checkin_minutes))
            if payload.inactivity_checkin_minutes is not None
            else prof["inactivity_checkin_minutes"]
        )
        escalation_plan = (
            payload.escalation_plan
            if payload.escalation_plan in ("prompt_only", "notify_caregiver", "notify_doctor_and_caregiver")
            else prof["escalation_plan"]
        )
        escalation_wait_seconds = (
            max(15, min(600, payload.escalation_wait_seconds))
            if payload.escalation_wait_seconds is not None
            else prof["escalation_wait_seconds"]
        )
        high_contrast = (
            (1 if payload.high_contrast else 0) if payload.high_contrast is not None else prof["high_contrast"]
        )
        enabled_json = (
            json.dumps(payload.enabled_card_ids)
            if payload.enabled_card_ids is not None
            else prof["enabled_card_ids_json"]
        )

        conn.execute(
            """
            UPDATE patient_profiles
            SET age = ?, condition_summary = ?, assigned_doctor_id = ?, assigned_caregiver_id = ?,
                button_size = ?, auto_audio = ?, zero_literacy_default = ?, independent_mode_default = ?,
                access_method = ?, scan_interval_ms = ?, dwell_time_ms = ?,
                eye_sensitivity = ?, head_sensitivity = ?, voice_control_enabled = ?, onboarding_completed = ?,
                inactivity_checkin_minutes = ?, escalation_plan = ?, escalation_wait_seconds = ?,
                high_contrast = ?, enabled_card_ids_json = ?, updated_at = ?
            WHERE user_id = ?
            """,
            (
                age,
                condition_summary,
                assigned_doctor_id,
                assigned_caregiver_id,
                button_size,
                auto_audio,
                zero_literacy_default,
                independent_mode_default,
                access_method,
                scan_interval_ms,
                dwell_time_ms,
                eye_sensitivity,
                head_sensitivity,
                voice_control_enabled,
                onboarding_completed,
                inactivity_checkin_minutes,
                escalation_plan,
                escalation_wait_seconds,
                high_contrast,
                enabled_json,
                now,
                patient_id,
            ),
        )
        bundle = _fetch_patient_bundle(conn, patient_id)

    await manager.send_to_user(patient_id, {"type": "profile_updated", **bundle})
    return bundle


# ---------- Contacts ----------

@app.get("/api/patients/{patient_id}/contacts")
def get_contacts(patient_id: str, current_user: dict = Depends(get_current_user)):
    _assert_patient_access(current_user, patient_id)
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM contacts WHERE patient_id = ? ORDER BY is_emergency DESC, created_at ASC",
            (patient_id,),
        ).fetchall()
        contacts = []
        for r in rows:
            d = dict(r)
            d["is_emergency"] = bool(d["is_emergency"])
            contacts.append(d)
        return {"contacts": contacts}


@app.post("/api/patients/{patient_id}/contacts")
def add_contact(
    patient_id: str,
    payload: ContactCreateRequest,
    current_user: dict = Depends(get_current_user),
):
    _assert_patient_access(current_user, patient_id)
    cid = f"cnt-{uuid.uuid4().hex[:8]}"
    now = utc_now()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO contacts (id, patient_id, name, relationship, phone, is_emergency, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (cid, patient_id, payload.name.strip(), payload.relationship.strip(), payload.phone.strip(), 1 if payload.is_emergency else 0, now),
        )
        row = conn.execute("SELECT * FROM contacts WHERE id = ?", (cid,)).fetchone()
        d = dict(row)
        d["is_emergency"] = bool(d["is_emergency"])
        return {"contact": d}


@app.delete("/api/patients/{patient_id}/contacts/{contact_id}")
def delete_contact(patient_id: str, contact_id: str, current_user: dict = Depends(get_current_user)):
    _assert_patient_access(current_user, patient_id)
    with get_db() as conn:
        conn.execute("DELETE FROM contacts WHERE id = ? AND patient_id = ?", (contact_id, patient_id))
    return {"deleted": True}


# ---------- Custom Cards ----------

@app.get("/api/patients/{patient_id}/custom-cards")
def get_custom_cards(patient_id: str, current_user: dict = Depends(get_current_user)):
    _assert_patient_access(current_user, patient_id)
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM custom_cards WHERE patient_id = ? ORDER BY created_at DESC",
            (patient_id,),
        ).fetchall()
        cards = []
        for r in rows:
            d = dict(r)
            d["is_active"] = bool(d["is_active"])
            cards.append(d)
        return {"cards": cards}


@app.post("/api/patients/{patient_id}/custom-cards")
def create_custom_card(
    patient_id: str,
    payload: CustomCardRequest,
    current_user: dict = Depends(get_current_user),
):
    _assert_patient_access(current_user, patient_id)
    card_id = f"custom-{uuid.uuid4().hex[:8]}"
    now = utc_now()
    translated = translate_multilingual(payload.label_en, "en")
    label_te = (payload.label_te or "").strip() or translated["te"]
    label_hi = (payload.label_hi or "").strip() or translated["hi"]
    speech_en = (payload.speech_en or "").strip() or payload.label_en.strip()
    speech_te = (payload.speech_te or "").strip() or label_te
    speech_hi = (payload.speech_hi or "").strip() or label_hi

    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO custom_cards (
                id, patient_id, category, icon_name, image_data, color,
                label_en, label_te, label_hi, speech_en, speech_te, speech_hi, is_active, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                card_id,
                patient_id,
                payload.category,
                payload.icon_name,
                payload.image_data,
                payload.color,
                payload.label_en.strip(),
                label_te,
                label_hi,
                speech_en,
                speech_te,
                speech_hi,
                1 if payload.is_active else 0,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM custom_cards WHERE id = ?", (card_id,)).fetchone()
        d = dict(row)
        d["is_active"] = bool(d["is_active"])
        return {"card": d}


@app.delete("/api/patients/{patient_id}/custom-cards/{card_id}")
def delete_custom_card(patient_id: str, card_id: str, current_user: dict = Depends(get_current_user)):
    _assert_patient_access(current_user, patient_id)
    with get_db() as conn:
        conn.execute("DELETE FROM custom_cards WHERE id = ? AND patient_id = ?", (card_id, patient_id))
    return {"deleted": True}


# ---------- Messages & Real-time Remote Doctor Connect ----------

@app.get("/api/messages/{patient_id}")
def get_patient_messages(patient_id: str, current_user: dict = Depends(get_current_user)):
    _assert_patient_access(current_user, patient_id)
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT m.*, u.full_name as sender_name, u.preferred_language as sender_language
            FROM messages m
            LEFT JOIN users u ON m.sender_id = u.id
            WHERE m.patient_id = ?
            ORDER BY m.created_at ASC
            """,
            (patient_id,),
        ).fetchall()
        return {"messages": [dict(r) for r in rows]}


@app.post("/api/messages")
async def send_message(payload: MessageCreateRequest, current_user: dict = Depends(get_current_user)):
    _assert_patient_access(current_user, payload.patient_id)
    if current_user["role"] == "patient" and current_user["id"] != payload.patient_id:
        raise HTTPException(status_code=403, detail="Cannot send messages on behalf of another patient.")

    now = utc_now()
    msg_id = f"msg-{uuid.uuid4().hex[:10]}"

    with get_db() as conn:
        # Deduplicate offline sync retries
        if payload.client_offline_id:
            existing = conn.execute(
                "SELECT * FROM messages WHERE client_offline_id = ? AND patient_id = ?",
                (payload.client_offline_id, payload.patient_id),
            ).fetchone()
            if existing:
                return {"message": dict(existing), "deduplicated": True}

        prof = conn.execute(
            "SELECT assigned_doctor_id, assigned_caregiver_id FROM patient_profiles WHERE user_id = ?",
            (payload.patient_id,),
        ).fetchone()
        doctor_id = payload.doctor_id or (prof["assigned_doctor_id"] if prof else "doc-rao")
        caregiver_id = prof["assigned_caregiver_id"] if prof else None

        # Ensure all 3 languages are populated
        text_en = payload.text_en.strip()
        text_te = payload.text_te.strip()
        text_hi = payload.text_hi.strip()
        base_text = (
            text_en
            if payload.source_language == "en" and text_en
            else text_te
            if payload.source_language == "te" and text_te
            else text_hi
            if payload.source_language == "hi" and text_hi
            else (text_en or text_te or text_hi)
        )
        if not (text_en and text_te and text_hi) and base_text:
            tr = translate_multilingual(base_text, payload.source_language if payload.source_language in ("en", "te", "hi") else "en")
            text_en = text_en or tr["en"]
            text_te = text_te or tr["te"]
            text_hi = text_hi or tr["hi"]

        # Check if recipient is connected in real time via WebSocket
        recipient_id = doctor_id if current_user["role"] == "patient" else payload.patient_id
        is_recipient_online = bool(recipient_id and manager.is_online(recipient_id))
        initial_status = "delivered" if is_recipient_online else "sent"
        delivered_at = now if is_recipient_online else ""

        conn.execute(
            """
            INSERT INTO messages (
                id, patient_id, doctor_id, sender_id, sender_role, card_id, message_type,
                text_en, text_te, text_hi, audio_base64, status, client_offline_id,
                created_at, delivered_at, reviewed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                msg_id,
                payload.patient_id,
                doctor_id,
                current_user["id"],
                current_user["role"],
                payload.card_id,
                payload.message_type,
                text_en,
                text_te,
                text_hi,
                payload.audio_base64,
                initial_status,
                payload.client_offline_id,
                now,
                delivered_at,
                "",
            ),
        )

        row = conn.execute(
            """
            SELECT m.*, u.full_name as sender_name, u.preferred_language as sender_language
            FROM messages m
            LEFT JOIN users u ON m.sender_id = u.id
            WHERE m.id = ?
            """,
            (msg_id,),
        ).fetchone()
        msg_dict = dict(row)

    event = {"type": "new_message", "message": msg_dict}
    if doctor_id:
        await manager.send_to_user(doctor_id, event)
    await manager.send_to_user(payload.patient_id, event)
    if caregiver_id:
        await manager.send_to_user(caregiver_id, event)

    return {"message": msg_dict}


@app.patch("/api/messages/{message_id}/status")
async def update_message_status(
    message_id: str,
    payload: MessageStatusUpdateRequest,
    current_user: dict = Depends(get_current_user),
):
    if payload.status not in ("sent", "delivered", "reviewed"):
        raise HTTPException(status_code=400, detail="Invalid status")

    now = utc_now()
    with get_db() as conn:
        msg = conn.execute("SELECT * FROM messages WHERE id = ?", (message_id,)).fetchone()
        if not msg:
            raise HTTPException(status_code=404, detail="Message not found")
        _assert_patient_access(current_user, msg["patient_id"])

        delivered_at = msg["delivered_at"] or (now if payload.status in ("delivered", "reviewed") else "")
        reviewed_at = now if payload.status == "reviewed" else msg["reviewed_at"]

        conn.execute(
            "UPDATE messages SET status = ?, delivered_at = ?, reviewed_at = ? WHERE id = ?",
            (payload.status, delivered_at, reviewed_at, message_id),
        )
        updated = dict(conn.execute("SELECT * FROM messages WHERE id = ?", (message_id,)).fetchone())

    event = {"type": "message_status", "message": updated}
    await manager.send_to_user(updated["patient_id"], event)
    if updated.get("doctor_id"):
        await manager.send_to_user(updated["doctor_id"], event)
    return {"message": updated}


# ---------- Emergency Mode ----------

@app.post("/api/emergencies")
async def trigger_emergency(payload: EmergencyCreateRequest, current_user: dict = Depends(get_current_user)):
    _assert_patient_access(current_user, payload.patient_id)
    now = utc_now()
    em_id = f"em-{uuid.uuid4().hex[:8]}"

    with get_db() as conn:
        prof = conn.execute(
            "SELECT assigned_doctor_id, assigned_caregiver_id FROM patient_profiles WHERE user_id = ?",
            (payload.patient_id,),
        ).fetchone()
        doctor_id = prof["assigned_doctor_id"] if prof else "doc-rao"
        caregiver_id = prof["assigned_caregiver_id"] if prof else "cg-ravi"

        patient_row = conn.execute("SELECT full_name, phone FROM users WHERE id = ?", (payload.patient_id,)).fetchone()
        contacts = conn.execute(
            "SELECT id, name, relationship, phone FROM contacts WHERE patient_id = ? AND is_emergency = 1",
            (payload.patient_id,),
        ).fetchall()
        notified_list = [
            {
                "id": c["id"],
                "name": c["name"],
                "relationship": c["relationship"],
                "phone": c["phone"],
                "channel": "in-app-realtime",
                "delivered": True,
            }
            for c in contacts
        ]

        lat = payload.latitude if payload.location_shared else None
        lng = payload.longitude if payload.location_shared else None

        conn.execute(
            """
            INSERT INTO emergencies (
                id, patient_id, doctor_id, status, latitude, longitude, location_shared,
                notified_contacts_json, note, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                em_id,
                payload.patient_id,
                doctor_id,
                "active",
                lat,
                lng,
                1 if payload.location_shared else 0,
                json.dumps(notified_list),
                payload.note or "Patient triggered emergency alert!",
                now,
            ),
        )

        # Also log as an urgent message in doctor thread so it appears prominently
        em_msg_id = f"msg-{uuid.uuid4().hex[:10]}"
        conn.execute(
            """
            INSERT INTO messages (
                id, patient_id, doctor_id, sender_id, sender_role, card_id, message_type,
                text_en, text_te, text_hi, status, created_at, delivered_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                em_msg_id,
                payload.patient_id,
                doctor_id,
                current_user["id"],
                current_user["role"],
                "emergency",
                "emergency",
                "EMERGENCY ALERT: Patient needs urgent assistance!",
                "అత్యవసర హెచ్చరిక: రోగికి తక్షణ సహాయం కావాలి!",
                "आपातकालीन अलर्ट: रोगी को तुरंत सहायता की आवश्यकता है!",
                "delivered" if (doctor_id and manager.is_online(doctor_id)) else "sent",
                now,
                now if (doctor_id and manager.is_online(doctor_id)) else "",
            ),
        )

        em_row = dict(conn.execute("SELECT * FROM emergencies WHERE id = ?", (em_id,)).fetchone())
        em_row["notified_contacts"] = json.loads(em_row.pop("notified_contacts_json", "[]"))
        em_row["location_shared"] = bool(em_row["location_shared"])
        em_row["patient_name"] = patient_row["full_name"] if patient_row else "Patient"

        msg_row = dict(
            conn.execute(
                """
                SELECT m.*, u.full_name as sender_name, u.preferred_language as sender_language
                FROM messages m LEFT JOIN users u ON m.sender_id = u.id WHERE m.id = ?
                """,
                (em_msg_id,),
            ).fetchone()
        )

    alert_event = {"type": "emergency_alert", "emergency": em_row, "message": msg_row}
    if doctor_id:
        await manager.send_to_user(doctor_id, alert_event)
    if caregiver_id:
        await manager.send_to_user(caregiver_id, alert_event)
    await manager.send_to_user(payload.patient_id, alert_event)

    return {
        "emergency": em_row,
        "doctor_notified_realtime": bool(doctor_id and manager.is_online(doctor_id)),
        "disclaimer": "Demo alert delivered inside SpeakEasy AI to configured contacts and connected dashboard. In a life-threatening emergency, always call local emergency services (108 / 112 / 911).",
    }


@app.get("/api/emergencies/active")
def list_active_emergencies(current_user: dict = Depends(require_roles(["doctor", "caregiver"]))):
    with get_db() as conn:
        query = """
            SELECT e.*, u.full_name as patient_name, u.phone as patient_phone, u.preferred_language as patient_language
            FROM emergencies e
            JOIN users u ON e.patient_id = u.id
            LEFT JOIN patient_profiles p ON e.patient_id = p.user_id
            WHERE e.status = 'active'
        """
        params = []
        if current_user["role"] == "doctor":
            query += " AND (p.assigned_doctor_id = ? OR e.doctor_id = ?)"
            params.extend([current_user["id"], current_user["id"]])
        query += " ORDER BY e.created_at DESC"
        rows = conn.execute(query, params).fetchall()
        items = []
        for r in rows:
            d = dict(r)
            d["notified_contacts"] = json.loads(d.pop("notified_contacts_json", "[]"))
            d["location_shared"] = bool(d["location_shared"])
            items.append(d)
        return {"emergencies": items}


@app.patch("/api/emergencies/{emergency_id}/resolve")
async def resolve_emergency(
    emergency_id: str,
    current_user: dict = Depends(require_roles(["doctor", "caregiver"])),
):
    with get_db() as conn:
        em = conn.execute("SELECT * FROM emergencies WHERE id = ?", (emergency_id,)).fetchone()
        if not em:
            raise HTTPException(status_code=404, detail="Emergency not found")
        _assert_patient_access(current_user, em["patient_id"])
        conn.execute("UPDATE emergencies SET status = 'resolved' WHERE id = ?", (emergency_id,))
        updated = dict(conn.execute("SELECT * FROM emergencies WHERE id = ?", (emergency_id,)).fetchone())
        updated["notified_contacts"] = json.loads(updated.pop("notified_contacts_json", "[]"))
        updated["location_shared"] = bool(updated["location_shared"])
    await manager.send_to_user(updated["patient_id"], {"type": "emergency_resolved", "emergency": updated})
    return {"emergency": updated}


# ---------- Inactivity Check-In (Non-Emergency) ----------

@app.post("/api/checkins")
async def record_checkin(payload: CheckInRequest, current_user: dict = Depends(get_current_user)):
    _assert_patient_access(current_user, payload.patient_id)
    if payload.status not in ("prompted", "ok", "needs_help", "escalated_checkin"):
        raise HTTPException(status_code=400, detail="Invalid check-in status")

    now = utc_now()
    ci_id = f"ci-{uuid.uuid4().hex[:8]}"
    with get_db() as conn:
        prof = conn.execute(
            "SELECT assigned_doctor_id, assigned_caregiver_id, escalation_plan FROM patient_profiles WHERE user_id = ?",
            (payload.patient_id,),
        ).fetchone()
        patient_row = conn.execute("SELECT full_name FROM users WHERE id = ?", (payload.patient_id,)).fetchone()
        plan = prof["escalation_plan"] if prof else "notify_caregiver"
        doctor_id = prof["assigned_doctor_id"] if prof else "doc-rao"
        caregiver_id = prof["assigned_caregiver_id"] if prof else "cg-ravi"

        escalation_action = "none"
        if payload.status in ("needs_help", "escalated_checkin"):
            escalation_action = plan

        responded_at = now if payload.status in ("ok", "needs_help") else ""
        conn.execute(
            """
            INSERT INTO check_ins (id, patient_id, status, response_method, escalation_action, note, created_at, responded_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ci_id,
                payload.patient_id,
                payload.status,
                payload.response_method,
                escalation_action,
                payload.note,
                now,
                responded_at,
            ),
        )
        row = dict(conn.execute("SELECT * FROM check_ins WHERE id = ?", (ci_id,)).fetchone())
        row["patient_name"] = patient_row["full_name"] if patient_row else "Patient"

    # Non-emergency escalation notice strictly per explicit configuration
    if payload.status in ("needs_help", "escalated_checkin") and plan != "prompt_only":
        alert_payload = {"type": "checkin_alert", "checkin": row}
        if caregiver_id:
            await manager.send_to_user(caregiver_id, alert_payload)
        if plan == "notify_doctor_and_caregiver" and doctor_id:
            await manager.send_to_user(doctor_id, alert_payload)

    return {"checkin": row}


@app.get("/api/checkins/active/alerts")
def list_checkin_alerts(current_user: dict = Depends(require_roles(["doctor", "caregiver"]))):
    with get_db() as conn:
        query = """
            SELECT c.*, u.full_name as patient_name
            FROM check_ins c
            JOIN users u ON c.patient_id = u.id
            LEFT JOIN patient_profiles p ON c.patient_id = p.user_id
            WHERE c.status IN ('needs_help', 'escalated_checkin')
        """
        params = []
        if current_user["role"] == "doctor":
            query += " AND p.assigned_doctor_id = ?"
            params.append(current_user["id"])
        query += " ORDER BY c.created_at DESC LIMIT 20"
        rows = conn.execute(query, params).fetchall()
        return {"checkins": [dict(r) for r in rows]}


@app.patch("/api/checkins/{checkin_id}/resolve")
def resolve_checkin(checkin_id: str, current_user: dict = Depends(require_roles(["doctor", "caregiver"]))):
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM check_ins WHERE id = ?", (checkin_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Check-in not found")
        _assert_patient_access(current_user, existing["patient_id"])
        conn.execute("UPDATE check_ins SET status = 'resolved' WHERE id = ?", (checkin_id,))
        row = conn.execute("SELECT * FROM check_ins WHERE id = ?", (checkin_id,)).fetchone()
        return {"checkin": dict(row)}


@app.get("/api/checkins/{patient_id}")
def get_patient_checkins(patient_id: str, current_user: dict = Depends(get_current_user)):
    _assert_patient_access(current_user, patient_id)
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM check_ins WHERE patient_id = ? ORDER BY created_at DESC LIMIT 25",
            (patient_id,),
        ).fetchall()
        return {"checkins": [dict(r) for r in rows]}


# ---------- Translation & TTS ----------

@app.post("/api/translate")
def translate_endpoint(payload: TranslateRequest, current_user: dict = Depends(get_current_user)):
    return translate_multilingual(payload.text, payload.source_lang)


@app.get("/api/tts")
def tts_endpoint(text: str = Query(..., min_length=1, max_length=500), lang: str = Query("te")):
    mp3_path = synthesize_tts_mp3(text, lang)
    if not mp3_path:
        raise HTTPException(status_code=503, detail="TTS audio unavailable offline; use browser speech synthesis.")
    return FileResponse(mp3_path, media_type="audio/mpeg", filename="speech.mp3")


# ---------- WebSocket Real-time Messaging & WebRTC Signaling ----------

@app.websocket("/ws/{user_id}")
async def websocket_endpoint(websocket: WebSocket, user_id: str, token: Optional[str] = Query(None)):
    payload = decode_token(token) if token else None
    if not payload or payload.get("sub") != user_id:
        await websocket.close(code=4401)
        return

    await manager.connect(user_id, websocket)
    try:
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")
            # WebRTC peer-to-peer signaling relay
            if msg_type == "webrtc_signal":
                target_id = data.get("target_id")
                if target_id:
                    await manager.send_to_user(
                        target_id,
                        {
                            "type": "webrtc_signal",
                            "from_id": user_id,
                            "signal_type": data.get("signal_type"),
                            "payload": data.get("payload"),
                        },
                    )
            elif msg_type == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        manager.disconnect(user_id, websocket)
    except Exception:
        manager.disconnect(user_id, websocket)
