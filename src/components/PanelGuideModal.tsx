'use client';

import React from 'react';
import { X, Award, Sparkles, Info, CheckCircle2, Layers } from 'lucide-react';

interface PanelGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PanelGuideModal: React.FC<PanelGuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  const comparisonRows = [
    {
      name: 'Monokristal (Half-Cell + MBB)',
      recommended: true,
      efficiency: '21.6% – 23.4%',
      color: 'Chuqur qora / antrasit',
      weight: '22 – 28 kg',
      price: "O'rta",
      bestFor: 'Uy va tijorat tomlari uchun eng optimal',
    },
    {
      name: 'Ikkifazali (Bifacial)',
      recommended: true,
      efficiency: '21.5% – 22.8% (+15% albedo)',
      color: 'Ikki tomonlama shaffof shisha',
      weight: '31 – 34 kg',
      price: "O'rta / Yuqori",
      bestFor: 'Oq tom va yerdagi kronshteynlar uchun ideal',
    },
    {
      name: 'Polikristal',
      recommended: false,
      efficiency: '16.5% – 17.5%',
      color: "To'q ko'k kristall",
      weight: '22 – 24.5 kg',
      price: 'Arzon (Byudjet)',
      bestFor: "Katta bo'sh maydonli byudjet loyihalar",
    },
    {
      name: 'Quyosh Kafeli (CIGS)',
      recommended: false,
      efficiency: '18.0% – 19.0%',
      color: 'Cherepitsa / slanets',
      weight: '11 – 12 kg',
      price: 'Yuqori (Premium)',
      bestFor: 'Yangi zamonaviy uy tomlari (dizayn)',
    },
    {
      name: 'Moslashuvchan (PET/ETFE)',
      recommended: false,
      efficiency: '19.5% – 20.5%',
      color: 'Qora yupqa qatlam',
      weight: '3.0 – 3.5 kg',
      price: "O'rta",
      bestFor: 'Notekis tomlar, kichik va yengil inshootlar',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-navy-950/70 backdrop-blur-sm animate-in fade-in overflow-y-auto">
      <div className="bg-white dark:bg-navy-900 rounded-3xl max-w-3xl w-full p-5 sm:p-7 shadow-2xl border border-cream-200 dark:border-navy-700 relative my-auto max-h-[90vh] overflow-y-auto text-navy-900 dark:text-cream-100">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-gray-400 hover:text-navy-900 dark:hover:text-white rounded-xl hover:bg-cream-100 dark:hover:bg-navy-800"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 mb-4">
          <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 border border-amber-200 dark:border-amber-800">
            <Info className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black text-navy-950 dark:text-white">
              Qaysi Quyosh Paneli Mos? — Muhandislik Qo&apos;llanmasi
            </h2>
            <p className="text-xs text-navy-600 dark:text-cream-300">
              Kristall turi, mexanik dizayn va hujayra texnologiyalari taqqoslovi
            </p>
          </div>
        </div>

        {/* Taqqoslash jadvali */}
        <div className="overflow-x-auto rounded-2xl border border-cream-200 dark:border-navy-700 mb-5">
          <table className="w-full text-left text-xs">
            <thead className="bg-cream-100 dark:bg-navy-800 text-navy-800 dark:text-cream-200 uppercase font-bold text-[10px]">
              <tr>
                <th className="px-3 py-2.5">Panel turi</th>
                <th className="px-3 py-2.5">Samaradorlik</th>
                <th className="px-3 py-2.5">Rang / Ko&apos;rinish</th>
                <th className="px-3 py-2.5">Vazn</th>
                <th className="px-3 py-2.5">Narx</th>
                <th className="px-3 py-2.5">Qayerga mos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200 dark:divide-navy-800 bg-white dark:bg-navy-900">
              {comparisonRows.map((row) => (
                <tr
                  key={row.name}
                  className={row.recommended ? 'bg-amber-50/40 dark:bg-amber-950/20' : ''}
                >
                  <td className="px-3 py-2.5 font-bold text-navy-950 dark:text-white">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{row.name}</span>
                      {row.recommended && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-black uppercase">
                          <Award className="w-2.5 h-2.5" />
                          Eng yaxshi tanlov
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {row.efficiency}
                  </td>
                  <td className="px-3 py-2.5">{row.color}</td>
                  <td className="px-3 py-2.5 font-mono">{row.weight}</td>
                  <td className="px-3 py-2.5 font-semibold">{row.price}</td>
                  <td className="px-3 py-2.5 text-gray-600 dark:text-cream-300">{row.bestFor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Half-Cell va MBB tushuntirishi */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 font-extrabold text-emerald-900 dark:text-emerald-200">
              <Layers className="w-4 h-4 text-emerald-600" />
              <span>Half-Cell (Yarim hujayra) texnologiyasi</span>
            </div>
            <p className="text-emerald-900/90 dark:text-emerald-200/90 leading-relaxed">
              Panel ikki mustaqil yuqori va pastki qismga bo&apos;lingan. Agar pastki qatorga daraxt yoki mo&apos;ri soyasi tushsa, butun panel o&apos;chib qolmaydi — yuqori yarmi <strong>100% quvvat bilan</strong> ishlashda davom etadi va qizib ketish kamayadi.
            </p>
          </div>

          <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 font-extrabold text-amber-950 dark:text-amber-200">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <span>MBB (Multi-Busbar) va Tavsiya</span>
            </div>
            <p className="text-amber-950/90 dark:text-amber-200/90 leading-relaxed">
              Ko&apos;p sonli ingichka oqim o&apos;tkazuvchi shinalar elektr yo&apos;qotishini kamaytiradi, mikro-yoriqlarga chidamlilikni oshiradi va 25+ yil barqaror xizmat qiladi. Uy va biznes uchun <strong>Half-Cell + MBB Monokristal</strong> yoki <strong>Ikkifazali</strong> panellar tavsiya etiladi.
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-navy-900 text-white font-bold text-xs flex items-center gap-1.5 hover:bg-navy-800"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Tushunarli</span>
          </button>
        </div>
      </div>
    </div>
  );
};
