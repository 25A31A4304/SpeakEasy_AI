/**
 * Extensible Assistive Hardware & Future BCI Adapter Architecture.
 *
 * Design Rule:
 * - Provides a uniform event interface (`onNavigateNext`, `onNavigatePrev`, `onSelect`, `onEmergency`, `onStop`)
 *   so external accessible switches (USB HID, Bluetooth switches, Gamepad buttons, WebSerial switches)
 *   plug directly into SpeakEasy AI's Adaptive Accessibility Engine.
 * - Includes an explicit future BCI/EEG hardware adapter contract that requires specialized hardware
 *   and NEVER simulates or fakes brain signals.
 */

export class AssistiveInputAdapter {
  constructor(name, kind) {
    this.name = name;
    this.kind = kind; // 'keyboard-switch' | 'gamepad-switch' | 'webhid-switch' | 'bci-hardware'
    this.connected = false;
    this.listeners = new Set();
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  emit(action, metadata = {}) {
    this.listeners.forEach((cb) => cb({ action, source: this.name, kind: this.kind, ...metadata }));
  }

  getStatus() {
    return {
      name: this.name,
      kind: this.kind,
      connected: this.connected,
      requiresHardware: this.kind !== 'keyboard-switch',
    };
  }

  async connect() {
    return false;
  }

  disconnect() {
    this.connected = false;
  }
}

export class GamepadSwitchAdapter extends AssistiveInputAdapter {
  constructor() {
    super('External USB / Bluetooth Switch (Gamepad API)', 'gamepad-switch');
    this.pollId = null;
    this.lastPressed = false;
  }

  async connect() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return false;
    this.connected = true;
    this.pollId = setInterval(() => {
      const pads = navigator.getGamepads?.() || [];
      const activePad = Array.from(pads).find(Boolean);
      if (!activePad) return;
      const primaryPressed = Boolean(activePad.buttons?.[0]?.pressed);
      const nextPressed = Boolean(activePad.buttons?.[1]?.pressed);
      if (primaryPressed && !this.lastPressed) {
        this.emit('select');
      } else if (nextPressed && !this.lastPressed) {
        this.emit('next');
      }
      this.lastPressed = primaryPressed || nextPressed;
    }, 90);
    return true;
  }

  disconnect() {
    if (this.pollId) clearInterval(this.pollId);
    this.pollId = null;
    super.disconnect();
  }
}

export class WebSerialSwitchAdapter extends AssistiveInputAdapter {
  constructor() {
    super('Serial / Sip-and-Puff Assistive Switch (WebSerial)', 'webhid-switch');
    this.port = null;
  }

  isSupported() {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  async connect() {
    if (!this.isSupported()) return false;
    try {
      this.port = await navigator.serial.requestPort();
      await this.port.open({ baudRate: 9600 });
      this.connected = true;
      return true;
    } catch {
      this.connected = false;
      return false;
    }
  }

  disconnect() {
    try {
      this.port?.close?.();
    } catch {
      // ignore
    }
    this.port = null;
    super.disconnect();
  }
}

export class FutureBCIHardwareAdapter extends AssistiveInputAdapter {
  constructor() {
    super('Future EEG / BCI Hardware Interface', 'bci-hardware');
  }

  async connect() {
    // Intentionally refuses to simulate fake brain signals.
    // Real BCI operation requires certified EEG/BCI hardware + vendor WebSocket/WebUSB SDK bridge.
    this.connected = false;
    return {
      connected: false,
      reason:
        'Specialized certified EEG/BCI hardware and vendor SDK bridge required. SpeakEasy AI does not simulate fake brain signals.',
    };
  }
}

export const ADAPTIVE_MODES = [
  {
    id: 'touch',
    title: 'Touch Communication',
    shortTitle: 'Touch',
    experimental: false,
    description: 'Large high-contrast picture cards for finger or stylus touch.',
  },
  {
    id: 'eye',
    title: 'Eye Tracking (Experimental)',
    shortTitle: 'Eye Gaze',
    experimental: true,
    description: 'Webcam-based experimental gaze/upper-face estimation with calibration & dwell countdown.',
  },
  {
    id: 'head',
    title: 'Head Movement Mode',
    shortTitle: 'Head Move',
    experimental: true,
    description: '3D head position & yaw/pitch tracking with calibration and dwell selection.',
  },
  {
    id: 'combined',
    title: 'Combined Eye + Head Mode',
    shortTitle: 'Eye + Head',
    experimental: true,
    description: 'Blends iris gaze estimation and 3D head pose smoothly with configurable weights.',
  },
  {
    id: 'switch',
    title: 'Switch Scanning Mode',
    shortTitle: 'Switch Scan',
    experimental: false,
    description: 'Sequential highlight scanning with Space/Enter or external adaptive switch.',
  },
  {
    id: 'voice',
    title: 'Voice Control Mode',
    shortTitle: 'Voice Cmd',
    experimental: false,
    description: 'Optional speech commands: Next, Previous, Select, Help, Stop.',
  },
];
