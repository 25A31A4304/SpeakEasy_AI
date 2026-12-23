import React, { useState } from 'react';
import { CATEGORIES } from '../data/communications';
import { PictureIllustration } from '../components/PictureIllustration';

export function CommunicationCategories({ cards, lang, onSelectCard }) {
  const [activeCategory, setActiveCategory] = useState('all');

  const filtered =
    activeCategory === 'all'
      ? cards
      : cards.filter((c) => (c.category || 'custom') === activeCategory);

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-5 pb-28 space-y-6">
      <div className="bg-white rounded-3xl p-5 border border-teal-100 shadow-sm">
        <h2 className="text-2xl font-extrabold text-slate-900 mb-3">
          {lang === 'te' ? 'సందేశ వర్గాలు' : lang === 'hi' ? 'संचार श्रेणियाँ' : 'Communication Categories'}
        </h2>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-4 py-3 rounded-2xl font-extrabold text-sm sm:text-base transition ${
                  active
                    ? `${cat.color} text-white shadow-md scale-[1.02]`
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {cat[lang] || cat.en}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center text-slate-500 border border-slate-200">
          No pictures in this category yet. Caregivers can add custom cards in Caregiver Mode.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {filtered.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelectCard(card)}
              className={`rounded-[2rem] border-4 p-5 flex flex-col items-center justify-center text-center gap-3 shadow hover:shadow-lg active:scale-95 transition min-h-[180px] ${
                card.bgClass || 'bg-teal-50 border-teal-300 text-teal-950'
              }`}
            >
              <PictureIllustration
                name={card.illustration || card.icon_name}
                imageData={card.image_data}
                className="w-20 h-20 sm:w-24 sm:h-24"
              />
              <div>
                <div className="text-lg font-extrabold">{card[lang] || card.en}</div>
                {lang !== 'en' && <div className="text-xs font-bold opacity-75">{card.en}</div>}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
