import { AnimatePresence, motion } from 'framer-motion';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAppConfig } from '../../hooks/useAppConfig';
import { downloadHeroImage } from '../../services/download';
import type { Hero } from '../../types/hero';
import { DownloadButton } from '../ui/DownloadButton';
import { Button3D } from '../ui/Button3D';

interface GalleryProps {
  heroes: Hero[];
  onOpen: (hero: Hero) => void;
  onAdventure: (hero: Hero) => void;
  onDelete: (hero: Hero) => void;
  onCreate: () => void;
}

/** Grid of saved heroes with open / adventure / two-step delete. */
export function Gallery({ heroes, onOpen, onAdventure, onDelete, onCreate }: GalleryProps) {
  const { features } = useAppConfig();
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (heroes.length === 0) {
    return (
      <div className="card-comic mx-auto flex max-w-lg flex-col items-center gap-4 p-8 text-center">
        <span className="text-7xl" aria-hidden>
          🖼️
        </span>
        <h2 className="font-display text-3xl font-black">הגלריה עוד ריקה</h2>
        <p className="text-lg">בואו ניצור את הגיבור הראשון!</p>
        <Button3D variant="pink" size="lg" onClick={onCreate}>
          🧪 למעבדה
        </Button3D>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <h2 className="font-display text-3xl font-black">🖼️ הגיבורים שלי ({heroes.length})</h2>
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence>
          {heroes.map((hero) => (
            <motion.li
              key={hero.id}
              layout
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0, rotate: -10 }}
              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              className="card-comic flex flex-col gap-3 p-3"
            >
              <button
                type="button"
                onClick={() => onOpen(hero)}
                className="flex flex-col gap-2"
                aria-label={`פתח את הכרטיס של ${hero.name}`}
              >
                <span className="font-display rounded-xl border-2 border-lab-ink bg-lab-yellow px-2 py-1 text-xl font-black">{hero.name}</span>
                <span className="overflow-hidden rounded-2xl">
                  <img src={hero.imageUrl} alt="" className="aspect-square w-full object-cover transition-transform hover:scale-105" />
                </span>
              </button>
              <p className="text-center text-lg font-bold">
                {hero.animals[0].emoji} {hero.animals[0].nameHe} ➕ {hero.animals[1].emoji} {hero.animals[1].nameHe}
              </p>
              <div className="flex gap-2">
                {features.story && (
                  <Button3D variant="pink" onClick={() => onAdventure(hero)} className="flex-1">
                    📖 סיפור
                  </Button3D>
                )}
                <DownloadButton label="הורדה" compact onDownload={() => downloadHeroImage(hero)} />
                {confirmId === hero.id ? (
                  <Button3D
                    variant="orange"
                    onClick={() => {
                      onDelete(hero);
                      setConfirmId(null);
                    }}
                    onBlur={() => setConfirmId(null)}
                    aria-label={`בטוח? למחוק את ${hero.name}`}
                  >
                    בטוח? 🗑️
                  </Button3D>
                ) : (
                  <Button3D variant="white" onClick={() => setConfirmId(hero.id)} aria-label={`מחק את ${hero.name}`}>
                    <Trash2 className="size-6" aria-hidden />
                  </Button3D>
                )}
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}
