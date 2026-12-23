import React from 'react';
import {
  Pill,
  PhoneCall,
  Armchair,
  MessageSquareHeart,
  HeartPulse,
  Thermometer,
  AlertTriangle,
} from 'lucide-react';

const ICON_MAP = {
  Pill,
  PhoneCall,
  Armchair,
  MessageSquareHeart,
  HeartPulse,
  Thermometer,
  AlertTriangle,
};

export function PictureIllustration({ name, imageData, className = 'w-20 h-20' }) {
  if (imageData) {
    return (
      <img
        src={imageData}
        alt={name || 'Custom'}
        className={`${className} rounded-2xl object-cover border-2 border-white shadow`}
      />
    );
  }

  switch (name) {
    case 'water':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="#e0f2fe" />
          <path d="M30 24 L70 24 L63 82 C62.5 85 60 87 57 87 L43 87 C40 87 37.5 85 37 82 Z" fill="#ffffff" stroke="#0284c7" strokeWidth="4" />
          <path d="M34 44 L66 44 L62 81 C61.5 83.5 59.5 85 57 85 L43 85 C40.5 85 38.5 83.5 38 81 Z" fill="#38bdf8" />
          <path d="M50 10 C50 10 58 20 58 26 C58 30.4 54.4 34 50 34 C45.6 34 42 30.4 42 26 C42 20 50 10 50 10 Z" fill="#0284c7" />
          <path d="M41 56 Q50 51 59 56" fill="none" stroke="#bae6fd" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );

    case 'food':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="#fef3c7" />
          <circle cx="50" cy="56" r="30" fill="#ffffff" stroke="#d97706" strokeWidth="4" />
          <circle cx="50" cy="56" r="21" fill="#fde68a" />
          <ellipse cx="44" cy="58" rx="11" ry="8" fill="#ffffff" />
          <circle cx="57" cy="53" r="6" fill="#ea580c" />
          <circle cx="48" cy="48" r="5" fill="#16a34a" />
          <path d="M38 22 Q41 16 38 11" fill="none" stroke="#b45309" strokeWidth="3" strokeLinecap="round" />
          <path d="M50 20 Q53 14 50 9" fill="none" stroke="#b45309" strokeWidth="3" strokeLinecap="round" />
          <path d="M62 22 Q65 16 62 11" fill="none" stroke="#b45309" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );

    case 'pain':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="#ffe4e6" />
          <circle cx="50" cy="40" r="18" fill="#fecdd3" stroke="#e11d48" strokeWidth="3.5" />
          <path d="M42 38 L46 41 M58 38 L54 41" stroke="#881337" strokeWidth="3" strokeLinecap="round" />
          <path d="M42 49 Q50 43 58 49" fill="none" stroke="#be123c" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M24 82 C26 65 37 60 50 60 C63 60 74 65 76 82" fill="#fb7185" stroke="#be123c" strokeWidth="3.5" />
          <path d="M74 18 L66 32 L75 32 L67 46" fill="none" stroke="#e11d48" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M25 20 L32 33 L24 34 L31 46" fill="none" stroke="#e11d48" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'help':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="#ffedd5" />
          <path d="M22 65 L40 48 L48 56 L30 74 Z" fill="#fdba74" stroke="#c2410c" strokeWidth="3" />
          <path d="M78 65 L60 48 L52 56 L70 74 Z" fill="#fb923c" stroke="#c2410c" strokeWidth="3" />
          <circle cx="50" cy="30" r="14" fill="#ea580c" />
          <path d="M50 23 L50 31" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="50" cy="36" r="2.2" fill="#ffffff" />
        </svg>
      );

    case 'toilet':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="#e0e7ff" />
          <rect x="30" y="20" width="16" height="30" rx="4" fill="#ffffff" stroke="#4338ca" strokeWidth="3.5" />
          <path d="M32 50 L72 50 C72 65 62 72 52 72 L40 72 C34 72 32 65 32 50 Z" fill="#ffffff" stroke="#4338ca" strokeWidth="3.5" />
          <path d="M40 72 L37 83 L63 83 L59 72" fill="#c7d2fe" stroke="#4338ca" strokeWidth="3.5" strokeLinejoin="round" />
          <rect x="35" y="26" width="6" height="3" rx="1.5" fill="#4338ca" />
        </svg>
      );

    case 'sleep':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="#ede9fe" />
          <path d="M18 68 L18 40 M82 68 L82 48 M18 60 L82 60" stroke="#6d28d9" strokeWidth="4.5" strokeLinecap="round" />
          <rect x="22" y="47" width="18" height="10" rx="4" fill="#ffffff" stroke="#6d28d9" strokeWidth="3" />
          <path d="M40 48 L78 48 C81 48 82 51 82 56 L40 56 Z" fill="#a78bfa" stroke="#6d28d9" strokeWidth="3" />
          <path d="M68 20 A11 11 0 1 0 80 32 A8 8 0 1 1 68 20 Z" fill="#f59e0b" />
          <text x="42" y="34" fontSize="14" fontWeight="bold" fill="#5b21b6">Z</text>
          <text x="53" y="26" fontSize="11" fontWeight="bold" fill="#5b21b6">z</text>
        </svg>
      );

    case 'family':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="#fce7f3" />
          <circle cx="34" cy="38" r="10" fill="#fbcfe8" stroke="#be185d" strokeWidth="3" />
          <path d="M19 74 C20 58 26 52 34 52 C42 52 48 58 49 74" fill="#f472b6" stroke="#be185d" strokeWidth="3" />
          <circle cx="66" cy="38" r="10" fill="#fbcfe8" stroke="#be185d" strokeWidth="3" />
          <path d="M51 74 C52 58 58 52 66 52 C74 52 80 58 81 74" fill="#ec4899" stroke="#be185d" strokeWidth="3" />
          <circle cx="50" cy="50" r="8" fill="#fde68a" stroke="#be185d" strokeWidth="3" />
          <path d="M39 78 C40 65 44 61 50 61 C56 61 60 65 61 78" fill="#fb7185" stroke="#be185d" strokeWidth="3" />
          <path d="M50 28 C46 21 37 22 37 29 C37 34 50 40 50 40 C50 40 63 34 63 29 C63 22 54 21 50 28 Z" fill="#e11d48" />
        </svg>
      );

    case 'doctor':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="#ccfbf1" />
          <circle cx="50" cy="36" r="15" fill="#fde68a" stroke="#0f766e" strokeWidth="3" />
          <path d="M24 80 C26 60 36 54 50 54 C64 54 74 60 76 80" fill="#ffffff" stroke="#0f766e" strokeWidth="3.5" />
          <path d="M39 55 Q50 70 61 55" fill="none" stroke="#0d9488" strokeWidth="3.5" />
          <circle cx="62" cy="67" r="4.5" fill="#0d9488" />
          <rect x="65" y="16" width="20" height="20" rx="5" fill="#0d9488" />
          <path d="M75 20 L75 32 M69 26 L81 26" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );

    case 'happy':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="#d1fae5" />
          <circle cx="50" cy="50" r="31" fill="#fde047" stroke="#059669" strokeWidth="4" />
          <circle cx="39" cy="43" r="4" fill="#064e3b" />
          <circle cx="61" cy="43" r="4" fill="#064e3b" />
          <path d="M35 56 Q50 72 65 56" fill="none" stroke="#065f46" strokeWidth="4.5" strokeLinecap="round" />
        </svg>
      );

    case 'unwell':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="#fef9c3" />
          <circle cx="50" cy="52" r="28" fill="#fde68a" stroke="#b45309" strokeWidth="3.5" />
          <path d="M36 45 L43 49 M64 45 L57 49" stroke="#78350f" strokeWidth="3" strokeLinecap="round" />
          <path d="M38 64 Q44 59 50 64 Q56 69 62 64" fill="none" stroke="#92400e" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="68" y="18" width="10" height="32" rx="5" fill="#ffffff" stroke="#dc2626" strokeWidth="3" />
          <circle cx="73" cy="46" r="6" fill="#dc2626" />
          <line x1="73" y1="26" x2="73" y2="44" stroke="#dc2626" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );

    case 'medicine':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="#ecfccb" />
          <rect x="26" y="34" width="32" height="46" rx="7" fill="#ffffff" stroke="#4d7c0f" strokeWidth="3.5" />
          <rect x="30" y="22" width="24" height="12" rx="3" fill="#84cc16" stroke="#4d7c0f" strokeWidth="3" />
          <path d="M42 47 L42 63 M34 55 L50 55" stroke="#dc2626" strokeWidth="4" strokeLinecap="round" />
          <g transform="rotate(-32 70 62)">
            <rect x="58" y="54" width="26" height="14" rx="7" fill="#f97316" stroke="#9a3412" strokeWidth="2.5" />
            <rect x="71" y="54" width="13" height="14" rx="6" fill="#ffffff" />
          </g>
        </svg>
      );

    case 'talk':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="#cffafe" />
          <path
            d="M22 30 C22 22 29 18 38 18 L66 18 C75 18 82 24 82 34 L82 54 C82 64 75 70 66 70 L44 70 L28 82 L32 69 C26 66 22 60 22 54 Z"
            fill="#ffffff"
            stroke="#0891b2"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <circle cx="40" cy="44" r="4.5" fill="#0891b2" />
          <circle cx="53" cy="44" r="4.5" fill="#0891b2" />
          <circle cx="66" cy="44" r="4.5" fill="#0891b2" />
        </svg>
      );

    default: {
      const IconComponent = ICON_MAP[name] || MessageSquareHeart;
      return (
        <div className={`${className} rounded-full bg-white/80 border-2 border-teal-200 flex items-center justify-center text-teal-700 shadow-sm`}>
          <IconComponent className="w-3/5 h-3/5" />
        </div>
      );
    }
  }
}
