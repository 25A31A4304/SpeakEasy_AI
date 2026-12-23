# SpeakEasy AI – AI-Powered Adaptive Remote Assistive Communication System

> **"Technology should adapt to the patient's abilities, not force the patient to adapt to technology."**

SpeakEasy AI is a full-stack, responsive healthcare accessibility platform for patients with speech disabilities, limited literacy, limited hand/body mobility, and patients living alone without a caregiver physically present.

## Core Capabilities
- **Zero Literacy Mode**: 12 large high-contrast picture cards with custom SVG illustrations, zero mandatory reading/typing, and multilingual audio guidance (**Telugu**, **English**, **Hindi**).
- **Adaptive Accessibility Engine**:
  - **Touch Communication Mode** (standard, large, extra-large cards)
  - **Eye Tracking Mode (Experimental)** (webcam gaze/upper-face estimation, calibration, dwell countdown, accidental-click guard, fallback modes)
  - **Head Movement Mode** (left/right movement navigation + nod/dwell confirmation, calibration, sensitivity slider)
  - **Switch Scanning Mode** (sequential scanning, `Space`/`Enter` + USB Gamepad & WebSerial external switch adapters)
  - **Voice Control Mode (Optional)** (`Next`, `Previous`, `Select`, `Help`, `Stop` commands via browser Speech Recognition)
  - **Extensible Hardware Adapter Layer** (`frontend/src/engine/assistiveHardwareAdapter.js`) ready for external switches and future certified BCI hardware (never simulates fake brain signals).
- **Independent Patient Mode & Inactivity Check-In**: Auto-opens the patient's saved accessibility profile, provides a gentle localized check-in prompt after inactivity (never treating inactivity as an emergency automatically), and follows the configured escalation plan.
- **Remote Doctor Connect & WebRTC Video Consultation**: Real-time WebSocket messaging, Telugu/English/Hindi auto-translation, spoken doctor replies, delivery/reviewed statuses, and WebRTC video calls with Accept/Reject, Mute, Camera toggle, and Text Chat fallback.
- **Offline Support (IndexedDB + localStorage)**: Stores cards, profiles, and outgoing message queues offline and syncs automatically when connectivity returns, with clear warnings that remote/emergency alerts require connectivity.
- **Privacy & Security**: PBKDF2 password hashing, HMAC-SHA256 tokens, strict role & doctor-assignment authorization, permission-based camera/mic/GPS access, and local-only in-memory camera processing (never recorded).

## Running Locally

### 1. Backend (FastAPI + SQLite + WebSocket)
```powershell
backend\.venv\Scripts\python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8010 --reload
```

### 2. Frontend (Vite + React)
```powershell
cd frontend
npm run dev
```
Open http://127.0.0.1:5178 in your browser.

### 3. Run Backend E2E & WebSocket Tests
```powershell
cd backend
.venv\Scripts\python test_e2e.py
```

## Demo Accounts (Isolated with `Demo Account` Badges)
- **Patient (Telugu Touch)**: `patient1` / `patient123` (`Lakshmi Devi`)
- **Patient (Hindi Touch)**: `patient2` / `patient123` (`Ramesh Sharma`)
- **Patient (Hands-Free Switch Scan)**: `patient3` / `patient123` (`Kiran Babu`, assigned to Dr. Meera Reddy)
- **Doctor (Hospital)**: `doctor1` / `doctor123` (`Dr. Anand Rao`)
- **Doctor (Telugu Neuro)**: `doctor2` / `doctor123` (`Dr. Meera Reddy`)
- **Caregiver**: `caregiver1` / `caregiver123` (`Ravi Kumar`)
