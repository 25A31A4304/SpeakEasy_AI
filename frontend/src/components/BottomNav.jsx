import React from 'react';
import {
  Grid,
  Sparkles,
  Compass,
  Layers,
  Stethoscope,
  Clock,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { UI_LABELS } from '../data/communications';

export function BottomNav({ currentPage, onNavigate, lang, unreadDoctorCount = 0 }) {
  const t = (key) => UI_LABELS[key]?.[lang] || UI_LABELS[key]?.en || key;

  const items = [
    { id: 'patient-home', label: t('home'), icon: Grid },
    { id: 'independent', label: t('independent'), icon: ShieldCheck },
    { id: 'zero-literacy', label: t('zeroLiteracy'), icon: Sparkles },
    { id: 'ai-guidance', label: t('guide'), icon: Compass },
    { id: 'categories', label: t('categories'), icon: Layers },
    { id: 'doctor-connect', label: t('doctorConnect'), icon: Stethoscope, badge: unreadDoctorCount },
    { id: 'history', label: t('history'), icon: Clock },
    { id: 'settings', label: t('settings'), icon: Settings },
  ];

  return (
    <nav
      aria-label="Patient navigation"
      className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-teal-100 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
    >
      <div className="max-w-5xl mx-auto px-1 sm:px-4 py-1.5 grid grid-cols-8 gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = currentPage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`relative flex flex-col items-center justify-center py-2 px-1 rounded-2xl transition ${
                active
                  ? 'bg-teal-600 text-white shadow-md'
                  : 'text-slate-600 hover:bg-teal-50 hover:text-teal-800'
              }`}
            >
              <Icon className="w-5 h-5 sm:w-6 sm:h-6 mb-0.5" />
              <span className="text-[10px] sm:text-xs font-bold leading-tight text-center truncate w-full">
                {item.label}
              </span>
              {item.badge > 0 && (
                <span className="absolute top-1 right-1.5 sm:right-3 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
