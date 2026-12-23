import React, { useEffect, useRef, useState } from 'react';

// ─────────────────────────────────────────────────────────────
//  Champ numérique tolérant (virgule ou point, borne au blur)
// ─────────────────────────────────────────────────────────────

export const clampNumber = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

export const fmtNumber = (value: number, decimals = 2) =>
  value.toLocaleString('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
    useGrouping: false
  });

export interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  unit?: string;
  decimals?: number;
}

export const NumberField: React.FC<NumberFieldProps> = ({
  label,
  value,
  onChange,
  min,
  max,
  unit,
  decimals = 2
}) => {
  const [draft, setDraft] = useState(() => fmtNumber(value, decimals));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) setDraft(fmtNumber(value, decimals));
  }, [value, decimals]);

  const parse = (raw: string): number =>
    parseFloat(raw.replace(',', '.').replace(/\s/g, ''));

  const reset = () => setDraft(fmtNumber(value, decimals));

  const handleBlur = () => {
    focusedRef.current = false;
    const n = parse(draft);
    if (!Number.isFinite(n)) {
      reset();
      return;
    }
    const clamped = clampNumber(n, min, max);
    if (Math.abs(clamped - value) > 0.005) {
      onChange(clamped);
      setDraft(fmtNumber(clamped, decimals));
    } else {
      // Évite de réintroduire une valeur arrondie différente de la valeur réelle
      reset();
    }
  };

  return (
    <label className="block">
      <span className="text-[11px] font-semibold text-dark-400">{label}</span>
      <div className="mt-1 flex items-center rounded-xl border border-dark-700/70 bg-dark-950/70 px-3 transition-colors focus-within:border-gold-400/60">
        <input
          type="text"
          inputMode="decimal"
          value={draft}
          onFocus={() => {
            focusedRef.current = true;
          }}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            const n = parse(raw);
            if (Number.isFinite(n) && n >= min && n <= max) onChange(n);
          }}
          onBlur={handleBlur}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
          }}
          className="w-full min-w-0 bg-transparent py-2 text-sm font-semibold text-dark-50 outline-none"
        />
        {unit && (
          <span className="ml-1 flex-shrink-0 text-[11px] font-semibold text-dark-400">
            {unit}
          </span>
        )}
      </div>
    </label>
  );
};

export default NumberField;
