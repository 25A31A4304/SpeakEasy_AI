import os
import hashlib
from typing import Dict

# Built-in offline phrase dictionary for reliable instant multilingual translation
OFFLINE_PHRASES = [
    {
        "keys": ["take rest", "rest", "sleep"],
        "en": "Please take rest and stay calm. I have reviewed your message.",
        "te": "దయచేసి విశ్రాంతి తీసుకోండి మరియు ప్రశాంతంగా ఉండండి. నేను మీ సందేశాన్ని చూశాను.",
        "hi": "कृपया आराम करें और शांत रहें। मैंने आपका संदेश देख लिया है।",
    },
    {
        "keys": ["drink water", "water"],
        "en": "Please drink some clean water slowly.",
        "te": "దయచేసి కొంచెం మంచినీళ్లు నెమ్మదిగా తాగండి.",
        "hi": "कृपया धीरे-धीरे थोड़ा साफ पानी पिएं।",
    },
    {
        "keys": ["medicine", "tablet", "pill"],
        "en": "Please take your prescribed medicine now.",
        "te": "దయచేసి మీకు సూచించిన మందులు ఇప్పుడు వేసుకోండి.",
        "hi": "कृपया अभी अपनी निर्धारित दवाई लें।",
    },
    {
        "keys": ["pain", "hurt", "aching"],
        "en": "I received your pain alert. Tell your caregiver where it hurts. I am checking on you right away.",
        "te": "మీ నొప్పి సందేశం నాకు అందింది. ఎక్కడ నొప్పిగా ఉందో మీ సహాయకుడికి చూపించండి. నేను వెంటనే చూస్తున్నాను.",
        "hi": "मुझे आपका दर्द का संदेश मिल गया है। अपने देखभालकर्ता को बताएं कि दर्द कहाँ है। मैं तुरंत देख रहा हूँ।",
    },
    {
        "keys": ["coming", "on the way", "help", "caregiver"],
        "en": "Help is on the way. Your caregiver has been notified.",
        "te": "సహాయం వస్తోంది. మీ కుటుంబ సభ్యులకు తెలియజేశాము.",
        "hi": "मदद आ रही है। आपके देखभालकर्ता को सूचित कर दिया गया है।",
    },
    {
        "keys": ["hospital", "clinic", "visit"],
        "en": "Please prepare to visit the hospital or stay ready for a video checkup.",
        "te": "దయచేసి ఆసుపత్రికి రావడానికి సిద్ధంగా ఉండండి లేదా వీడియో కాల్ కోసం వేచి ఉండండి.",
        "hi": "कृपया अस्पताल आने के लिए तैयार रहें या वीडियो कॉल की प्रतीक्षा करें।",
    },
    {
        "keys": ["breathe", "calm", "relax"],
        "en": "Take slow deep breaths. Everything will be alright.",
        "te": "నెమ్మదిగా లోతైన శ్వాస తీసుకోండి. అంతా సర్దుకుంటుంది.",
        "hi": "धीरे-धीरे गहरी सांस लें। सब ठीक हो जाएगा।",
    },
    {
        "keys": ["video", "call"],
        "en": "I am starting a video consultation with you now.",
        "te": "నేను ఇప్పుడు మీతో వీడియో కన్సల్టేషన్ ప్రారంభిస్తున్నాను.",
        "hi": "मैं अभी आपके साथ वीडियो परामर्श शुरू कर रहा हूँ।",
    },
]

TTS_CACHE_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "tts_cache")
os.makedirs(TTS_CACHE_DIR, exist_ok=True)


def translate_multilingual(text: str, source_lang: str = "en") -> Dict[str, str]:
    """Translate text into en, te, and hi using GoogleTranslator when online, with reliable offline fallback."""
    clean = (text or "").strip()
    if not clean:
        return {"en": "", "te": "", "hi": ""}

    result = {"en": clean, "te": clean, "hi": clean}
    result[source_lang] = clean

    # Check offline dictionary match first for medical/care clarity
    lower = clean.lower()
    matched_dict = None
    for entry in OFFLINE_PHRASES:
        if any(k in lower for k in entry["keys"]):
            matched_dict = entry
            break

    # Attempt online translation via deep_translator
    try:
        from deep_translator import GoogleTranslator

        for target in ("en", "te", "hi"):
            if target == source_lang:
                result[target] = clean
            else:
                translated = GoogleTranslator(source=source_lang, target=target).translate(clean)
                if translated:
                    result[target] = translated
        return result
    except Exception:
        # Offline fallback: if dictionary matched, supplement missing languages cleanly
        if matched_dict:
            for target in ("en", "te", "hi"):
                if target != source_lang:
                    result[target] = f"{matched_dict[target]}"
        return result


def synthesize_tts_mp3(text: str, lang: str = "te") -> str | None:
    """Generate and cache an MP3 file using gTTS. Returns file path or None if offline/unavailable."""
    clean = (text or "").strip()
    if not clean:
        return None
    lang_code = lang if lang in ("en", "te", "hi") else "en"
    digest = hashlib.sha256(f"{lang_code}:{clean}".encode("utf-8")).hexdigest()[:24]
    out_path = os.path.join(TTS_CACHE_DIR, f"{lang_code}_{digest}.mp3")
    if os.path.exists(out_path) and os.path.getsize(out_path) > 0:
        return out_path
    try:
        from gtts import gTTS

        tts = gTTS(text=clean, lang=lang_code, slow=False)
        tts.save(out_path)
        return out_path
    except Exception:
        return None
