import os
import json
import sqlite3
import hashlib
import secrets
from datetime import datetime, timezone
from contextlib import contextmanager

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "speakeasy.db")


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, expected_hex = stored.split("$", 1)
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
        return secrets.compare_digest(dk.hex(), expected_hex)
    except Exception:
        return False


@contextmanager
def get_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db():
    with get_db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('patient', 'doctor', 'caregiver')),
                full_name TEXT NOT NULL,
                preferred_language TEXT NOT NULL DEFAULT 'te',
                phone TEXT DEFAULT '',
                specialty TEXT DEFAULT '',
                hospital TEXT DEFAULT '',
                is_available INTEGER NOT NULL DEFAULT 1,
                is_demo INTEGER NOT NULL DEFAULT 0,
                avatar_color TEXT DEFAULT '#0d9488',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS patient_profiles (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                age INTEGER DEFAULT 55,
                condition_summary TEXT DEFAULT '',
                assigned_doctor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
                assigned_caregiver_id TEXT REFERENCES users(id) ON DELETE SET NULL,
                button_size TEXT NOT NULL DEFAULT 'large',
                auto_audio INTEGER NOT NULL DEFAULT 1,
                zero_literacy_default INTEGER NOT NULL DEFAULT 0,
                independent_mode_default INTEGER NOT NULL DEFAULT 0,
                access_method TEXT NOT NULL DEFAULT 'touch',
                scan_interval_ms INTEGER NOT NULL DEFAULT 2200,
                dwell_time_ms INTEGER NOT NULL DEFAULT 1400,
                eye_sensitivity REAL NOT NULL DEFAULT 3.8,
                head_sensitivity REAL NOT NULL DEFAULT 2.9,
                voice_control_enabled INTEGER NOT NULL DEFAULT 0,
                onboarding_completed INTEGER NOT NULL DEFAULT 1,
                inactivity_checkin_minutes INTEGER NOT NULL DEFAULT 5,
                escalation_plan TEXT NOT NULL DEFAULT 'notify_caregiver',
                escalation_wait_seconds INTEGER NOT NULL DEFAULT 60,
                high_contrast INTEGER NOT NULL DEFAULT 0,
                enabled_card_ids_json TEXT NOT NULL DEFAULT '[]',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS check_ins (
                id TEXT PRIMARY KEY,
                patient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                status TEXT NOT NULL CHECK (status IN ('prompted', 'ok', 'needs_help', 'escalated_checkin', 'resolved')),
                response_method TEXT NOT NULL DEFAULT 'touch',
                escalation_action TEXT NOT NULL DEFAULT 'none',
                note TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                responded_at TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS contacts (
                id TEXT PRIMARY KEY,
                patient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                relationship TEXT NOT NULL,
                phone TEXT NOT NULL,
                is_emergency INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS custom_cards (
                id TEXT PRIMARY KEY,
                patient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                category TEXT NOT NULL DEFAULT 'custom',
                icon_name TEXT NOT NULL DEFAULT 'MessageSquareHeart',
                image_data TEXT DEFAULT '',
                color TEXT NOT NULL DEFAULT 'teal',
                label_en TEXT NOT NULL,
                label_te TEXT NOT NULL,
                label_hi TEXT NOT NULL,
                speech_en TEXT NOT NULL,
                speech_te TEXT NOT NULL,
                speech_hi TEXT NOT NULL,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                patient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                doctor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
                sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                sender_role TEXT NOT NULL CHECK (sender_role IN ('patient', 'doctor', 'caregiver')),
                card_id TEXT DEFAULT '',
                message_type TEXT NOT NULL DEFAULT 'card',
                text_en TEXT NOT NULL DEFAULT '',
                text_te TEXT NOT NULL DEFAULT '',
                text_hi TEXT NOT NULL DEFAULT '',
                audio_base64 TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'delivered', 'reviewed')),
                client_offline_id TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                delivered_at TEXT DEFAULT '',
                reviewed_at TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS emergencies (
                id TEXT PRIMARY KEY,
                patient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                doctor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
                status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'acknowledged', 'resolved')),
                latitude REAL,
                longitude REAL,
                location_shared INTEGER NOT NULL DEFAULT 0,
                notified_contacts_json TEXT NOT NULL DEFAULT '[]',
                note TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );
            """
        )

        # Safe column migrations for existing SQLite DBs
        existing_user_cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(users)").fetchall()
        }
        if "is_demo" not in existing_user_cols:
            conn.execute("ALTER TABLE users ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0")

        existing_cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(patient_profiles)").fetchall()
        }
        migrations = {
            "independent_mode_default": "INTEGER NOT NULL DEFAULT 0",
            "access_method": "TEXT NOT NULL DEFAULT 'touch'",
            "scan_interval_ms": "INTEGER NOT NULL DEFAULT 2200",
            "dwell_time_ms": "INTEGER NOT NULL DEFAULT 1400",
            "eye_sensitivity": "REAL NOT NULL DEFAULT 3.8",
            "head_sensitivity": "REAL NOT NULL DEFAULT 2.9",
            "voice_control_enabled": "INTEGER NOT NULL DEFAULT 0",
            "onboarding_completed": "INTEGER NOT NULL DEFAULT 1",
            "inactivity_checkin_minutes": "INTEGER NOT NULL DEFAULT 5",
            "escalation_plan": "TEXT NOT NULL DEFAULT 'notify_caregiver'",
            "escalation_wait_seconds": "INTEGER NOT NULL DEFAULT 60",
        }
        for col_name, col_def in migrations.items():
            if col_name not in existing_cols:
                conn.execute(f"ALTER TABLE patient_profiles ADD COLUMN {col_name} {col_def}")

        # Seed demo accounts if empty
        existing = conn.execute("SELECT COUNT(*) as cnt FROM users").fetchone()["cnt"]
        if existing == 0:
            now = utc_now()
            demo_users = [
                (
                    "doc-rao",
                    "doctor1",
                    hash_password("doctor123"),
                    "doctor",
                    "Dr. Anand Rao",
                    "en",
                    "+91 98490 77889",
                    "General Medicine & Rehabilitation",
                    "Apollo Care Hospital, Hyderabad",
                    1,
                    1,
                    "#0d9488",
                    now,
                ),
                (
                    "doc-meera",
                    "doctor2",
                    hash_password("doctor123"),
                    "doctor",
                    "Dr. Meera Reddy",
                    "te",
                    "+91 98490 33445",
                    "Neurology & Speech Therapy",
                    "KIMS Neuro Center, Vijayawada",
                    1,
                    1,
                    "#0284c7",
                    now,
                ),
                (
                    "cg-ravi",
                    "caregiver1",
                    hash_password("caregiver123"),
                    "caregiver",
                    "Ravi Kumar",
                    "te",
                    "+91 98480 11223",
                    "Family Caregiver (Son)",
                    "Home Care",
                    1,
                    1,
                    "#059669",
                    now,
                ),
                (
                    "pat-lakshmi",
                    "patient1",
                    hash_password("patient123"),
                    "patient",
                    "Lakshmi Devi",
                    "te",
                    "+91 98480 11223",
                    "",
                    "Home - Guntur",
                    1,
                    1,
                    "#0f766e",
                    now,
                ),
                (
                    "pat-ramesh",
                    "patient2",
                    hash_password("patient123"),
                    "patient",
                    "Ramesh Sharma",
                    "hi",
                    "+91 98201 55667",
                    "",
                    "Home - Secunderabad",
                    1,
                    1,
                    "#2563eb",
                    now,
                ),
                (
                    "pat-kiran",
                    "patient3",
                    hash_password("patient123"),
                    "patient",
                    "Kiran Babu",
                    "te",
                    "+91 98480 99001",
                    "",
                    "Home - Vijayawada",
                    1,
                    1,
                    "#7c3aed",
                    now,
                ),
            ]
            conn.executemany(
                """
                INSERT INTO users (
                    id, username, password_hash, role, full_name, preferred_language,
                    phone, specialty, hospital, is_available, is_demo, avatar_color, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                demo_users,
            )

            default_cards = [
                "water", "food", "pain", "help", "toilet",
                "sleep", "family", "doctor", "happy", "unwell",
                "medicine", "talk"
            ]
            conn.execute(
                """
                INSERT INTO patient_profiles (
                    user_id, age, condition_summary, assigned_doctor_id, assigned_caregiver_id,
                    button_size, auto_audio, zero_literacy_default, high_contrast, enabled_card_ids_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "pat-lakshmi",
                    62,
                    "Post-stroke speech difficulty (Aphasia) • Prefers Telugu audio guidance",
                    "doc-rao",
                    "cg-ravi",
                    "large",
                    1,
                    0,
                    0,
                    json.dumps(default_cards),
                    now,
                ),
            )
            conn.execute(
                """
                INSERT INTO patient_profiles (
                    user_id, age, condition_summary, assigned_doctor_id, assigned_caregiver_id,
                    button_size, auto_audio, zero_literacy_default, high_contrast, enabled_card_ids_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "pat-ramesh",
                    58,
                    "Vocal cord recovery • Prefers Hindi audio guidance",
                    "doc-rao",
                    "cg-ravi",
                    "large",
                    1,
                    0,
                    0,
                    json.dumps(default_cards),
                    now,
                ),
            )
            conn.execute(
                """
                INSERT INTO patient_profiles (
                    user_id, age, condition_summary, assigned_doctor_id, assigned_caregiver_id,
                    button_size, auto_audio, zero_literacy_default, independent_mode_default,
                    access_method, high_contrast, enabled_card_ids_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "pat-kiran",
                    49,
                    "Limited hand mobility • Uses Independent Switch Scanning Mode",
                    "doc-meera",
                    "cg-ravi",
                    "xlarge",
                    1,
                    0,
                    1,
                    "switch",
                    0,
                    json.dumps(default_cards),
                    now,
                ),
            )

            contacts = [
                ("cnt-1", "pat-lakshmi", "Ravi Kumar", "Son (Primary Caregiver)", "+91 98480 11223", 1, now),
                ("cnt-2", "pat-lakshmi", "Sunitha Devi", "Daughter", "+91 98480 44556", 1, now),
                ("cnt-3", "pat-lakshmi", "Dr. Anand Rao", "Remote Doctor", "+91 98490 77889", 0, now),
            ]
            conn.executemany(
                """
                INSERT INTO contacts (id, patient_id, name, relationship, phone, is_emergency, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                contacts,
            )

            custom_cards = [
                (
                    "custom-medicine",
                    "pat-lakshmi",
                    "health",
                    "Pill",
                    "",
                    "emerald",
                    "I want my medicine",
                    "నాకు మందులు కావాలి",
                    "मुझे मेरी दवाई चाहिए",
                    "I want my medicine.",
                    "నాకు నా మందులు కావాలి.",
                    "मुझे मेरी दवाई चाहिए।",
                    1,
                    now,
                ),
                (
                    "custom-daughter",
                    "pat-lakshmi",
                    "family",
                    "PhoneCall",
                    "",
                    "pink",
                    "Please call my daughter",
                    "దయచేసి మా అమ్మాయికి ఫోన్ చేయండి",
                    "कृपया मेरी बेटी को फोन करें",
                    "Please call my daughter.",
                    "దయచేసి మా అమ్మాయికి ఫోన్ చేయండి.",
                    "कृपया मेरी बेटी को फोन करें।",
                    1,
                    now,
                ),
                (
                    "custom-sit",
                    "pat-lakshmi",
                    "needs",
                    "Armchair",
                    "",
                    "amber",
                    "Please help me sit down",
                    "దయచేసి నన్ను కూర్చోబెట్టండి",
                    "कृपया मुझे बैठने में मदद करें",
                    "Please help me sit down.",
                    "దయచేసి నన్ను కూర్చోబెట్టండి.",
                    "कृपया मुझे बैठने में मदद करें।",
                    1,
                    now,
                ),
            ]
            conn.executemany(
                """
                INSERT INTO custom_cards (
                    id, patient_id, category, icon_name, image_data, color,
                    label_en, label_te, label_hi, speech_en, speech_te, speech_hi, is_active, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                custom_cards,
            )

            # Initial historical message pair for demo context
            conn.execute(
                """
                INSERT INTO messages (
                    id, patient_id, doctor_id, sender_id, sender_role, card_id, message_type,
                    text_en, text_te, text_hi, status, created_at, delivered_at, reviewed_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "msg-seed-1",
                    "pat-lakshmi",
                    "doc-rao",
                    "pat-lakshmi",
                    "patient",
                    "happy",
                    "card",
                    "I am happy and feeling better today.",
                    "నేను సంతోషంగా ఉన్నాను.",
                    "मैं खुश हूँ और बेहतर महसूस कर रहा हूँ।",
                    "reviewed",
                    now,
                    now,
                    now,
                ),
            )
            conn.execute(
                """
                INSERT INTO messages (
                    id, patient_id, doctor_id, sender_id, sender_role, card_id, message_type,
                    text_en, text_te, text_hi, status, created_at, delivered_at, reviewed_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "msg-seed-2",
                    "pat-lakshmi",
                    "doc-rao",
                    "doc-rao",
                    "doctor",
                    "",
                    "text",
                    "Glad to hear that! Please drink water and take your evening medicine on time.",
                    "సంతోషం! దయచేసి నీళ్లు తాగండి మరియు సమయానికి మందులు వేసుకోండి.",
                    "यह जानकर खुशी हुई! कृपया पानी पिएं और समय पर अपनी दवाई लें।",
                    "delivered",
                    now,
                    now,
                    "",
                ),
            )
