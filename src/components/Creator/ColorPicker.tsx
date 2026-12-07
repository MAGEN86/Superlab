import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { COLORS, MAX_COLORS } from '../../data/options';
import { useLang } from '../../hooks/useLang';
import { colorName } from '../../i18n/options';

interface ColorPickerProps {
  selected: string[];
  onChange: (next: string[]) => void;
}

/** Up to MAX_COLORS costume colors; picking a 4th replaces the oldest. */
export function ColorPicker({ selected, onChange }: ColorPickerProps) {
  const lang = useLang();
  const toggle = (hex: string) => {
    if (selected.includes(hex)) onChange(selected.filter((c) => c !== hex));
    else onChange([...selected, hex].slice(-MAX_COLORS));
  };

  return (
    <div className="flex flex-wrap gap-3">
      {COLORS.map((color) => {
        const index = selected.indexOf(color.hex);
        const isOn = index >= 0;
        return (
          <motion.button
            key={color.hex}
            type="button"
            aria-pressed={isOn}
            aria-label={colorName(color, lang)}
            title={colorName(color, lang)}
            onClick={() => toggle(color.hex)}
            whileTap={{ scale: 0.9 }}
            animate={{ scale: isOn ? 1.12 : 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 20 }}
            className={`relative flex size-14 items-center justify-center rounded-2xl border-[3px] border-lab-ink shadow-pop-sm ${
              isOn ? 'ring-4 ring-lab-purple' : ''
            }`}
            style={{ backgroundColor: color.hex }}
          >
            {isOn && (
              <span className="flex size-7 items-center justify-center rounded-full bg-white text-sm font-black text-lab-ink">
                {index === 0 ? <Check className="size-4" strokeWidth={3} aria-hidden /> : index + 1}
              </span>
            )}
          </motion.button>
        );
      })}
    </div>
  );
}
