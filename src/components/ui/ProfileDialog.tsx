import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useLang, useT } from '../../hooks/useLang';
import { cleanProfileName, MAX_PROFILE_NAME, PROFILE_AGES, PROFILE_EMOJIS, suggestProfileName } from '../../services/profile';
import { playSound } from '../../services/sound';
import type { KidProfile, ProfileAge, ProfileGender } from '../../types/profile';
import { Button3D } from './Button3D';
import { DIALOG_ATTR, toBody } from './dialogLayer';
import { wearsCrown } from '../../services/appConfig';
import { ProfileAvatar } from './ProfileAvatar';

interface ProfileDialogProps {
  profile: KidProfile;
  /** Google's photo of the signed-in user (the preview until an emoji is picked). */
  photoUrl?: string;
  onSave: (profile: KidProfile) => void;
  onClose: () => void;
}

/**
 * "🧑‍🔬 הפרופיל שלי": a nickname (🎲 suggests one), a picture (a lab emoji – never an
 * uploaded photo), how to speak to the child (girl / boy / either) and an age that sets the reading level of new books.
 */
export function ProfileDialog({ profile, photoUrl, onSave, onClose }: ProfileDialogProps) {
  const t = useT();
  const lang = useLang();
  const [name, setName] = useState(profile.name ?? '');
  const [picked, setPicked] = useState<string | undefined>(profile.emoji);
  const [gender, setGender] = useState<ProfileGender | undefined>(profile.gender);
  const [age, setAge] = useState<ProfileAge | undefined>(profile.age);
  const cleaned = cleanProfileName(name);
  const nameRefused = name.trim() !== '' && cleaned === '';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = () => {
    playSound('fanfare');
    onSave({ ...(cleaned ? { name: cleaned } : {}), ...(picked ? { emoji: picked } : {}), ...(gender ? { gender } : {}), ...(age ? { age } : {}) });
    onClose();
  };

  const pick = (selected: boolean) =>
    `flex min-h-12 items-center justify-center gap-1.5 rounded-2xl border-[3px] px-2 text-base leading-tight font-bold sm:gap-2 sm:px-3 transition-colors sm:text-lg ${
      selected ? 'border-lab-ink bg-lab-purple text-white shadow-pop-sm' : 'tile-soft border-lab-purple/25 text-lab-ink'
    }`;
  const ring = (selected: boolean) =>
    `relative flex size-14 items-center justify-center overflow-hidden rounded-full border-[3px] text-3xl transition-transform sm:size-16 ${
      selected ? 'scale-110 border-lab-purple ring-[3px] ring-lab-yellow sm:ring-4' : 'border-lab-ink/15 bg-lab-mist hover:scale-105'
    }`;
  const heading = 'font-display text-base font-black sm:text-xl';
  const preview: KidProfile = picked ? { emoji: picked } : {};

  return toBody(
    <motion.div
      {...DIALOG_ATTR}
      className="fixed inset-0 z-50 flex items-center justify-center bg-lab-ink/60 p-3 backdrop-blur-sm sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-title"
        initial={{ scale: 0.85, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        onClick={(e) => e.stopPropagation()}
        className="card-comic flex max-h-full w-full max-w-lg flex-col gap-3 overflow-y-auto p-4 sm:gap-5 sm:p-6"
      >
        <div className="flex items-center gap-3">
          <ProfileAvatar profile={preview} photoUrl={photoUrl} className="size-12 border-[3px] sm:size-16 border-lab-ink bg-lab-purple/80" emojiClass="text-3xl sm:text-4xl" crown={wearsCrown()} crownClass="text-2xl sm:text-3xl" />
          <div className="min-w-0">
            <h2 id="profile-title" className="font-display text-xl font-black sm:text-3xl">
              {t('profile.title')}
            </h2>
            <p className="truncate text-base font-bold text-lab-purple">{cleaned || t('profile.noName')}</p>
          </div>
        </div>

        {/* 🏷️ nickname */}
        <section className="flex flex-col gap-1.5 sm:gap-2">
          <label htmlFor="profile-name" className={heading}>
            🏷️ {t('profile.nameLabel')}
          </label>
          <div className="flex gap-2">
            <input
              id="profile-name"
              value={name}
              maxLength={MAX_PROFILE_NAME + 4}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('profile.namePlaceholder')}
              autoComplete="off"
              aria-invalid={nameRefused}
              aria-describedby="profile-name-hint"
              className="min-h-12 min-w-0 flex-1 rounded-2xl border-[3px] border-lab-ink/30 bg-white px-4 text-lg font-bold focus:border-lab-purple focus:outline-none"
            />
            <Button3D
              variant="sky"
              aria-label={t('profile.suggestName')}
              title={t('profile.suggestName')}
              onClick={() => {
                playSound('whoosh');
                setName(suggestProfileName(lang, gender));
              }}
              className="shrink-0 !px-3 text-2xl"
            >
              🎲
            </Button3D>
          </div>
          <p id="profile-name-hint" className={`text-sm font-semibold ${nameRefused ? 'text-lab-pink' : 'text-lab-ink/60 max-sm:sr-only'}`}>
            {nameRefused ? t('profile.nameRefused') : t('profile.nameHint')}
          </p>
        </section>

        {/* 🖼️ picture */}
        <section className="flex flex-col gap-1.5 sm:gap-2">
          <h3 className={heading}>🖼️ {t('profile.pictureLabel')}</h3>
          <div className="grid grid-cols-8 gap-1 p-1 sm:gap-1.5" role="group" aria-label={t('profile.emojiPictures')}>
            {PROFILE_EMOJIS.map((emoji) => {
              const on = picked === emoji;
              return (
                <button key={emoji} type="button" aria-pressed={on} aria-label={emoji} onClick={() => setPicked(emoji)} className={`${ring(on)} !size-auto aspect-square !border-2 !text-xl sm:!border-[3px] sm:!text-3xl`}>
                  {emoji}
                </button>
              );
            })}
          </div>
        </section>

        {/* 👋 how to speak to the child */}
        <section className="flex flex-col gap-1.5 sm:gap-2">
          <h3 className={heading}>👋 {t('profile.genderLabel')}</h3>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('profile.genderLabel')}>
            {(
              [
                ['girl', '👧', t('profile.girl')],
                ['boy', '👦', t('profile.boy')],
                [undefined, '🙂', t('profile.either')],
              ] as const
            ).map(([value, emoji, label]) => (
              <button key={label} type="button" aria-pressed={gender === value} onClick={() => setGender(value)} className={pick(gender === value)}>
                <span aria-hidden className="text-xl sm:text-2xl">
                  {emoji}
                </span>
                {label}
              </button>
            ))}
          </div>
        </section>

        {/* 🎂 age → reading level of new books */}
        <section className="flex flex-col gap-1.5 sm:gap-2">
          <h3 className={heading}>🎂 {t('profile.ageLabel')}</h3>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('profile.ageLabel')}>
            {PROFILE_AGES.map((value) => (
              <button key={value} type="button" aria-pressed={age === value} onClick={() => setAge(age === value ? undefined : value)} className={pick(age === value)}>
                <span dir="ltr">{value}</span>
              </button>
            ))}
          </div>
          <p className="text-xs font-semibold text-lab-ink/60 sm:text-sm">{t('profile.ageHint')}</p>
        </section>

        <div className="flex gap-2">
          <Button3D variant="green" size="lg" onClick={save} disabled={nameRefused} className="flex-1 max-sm:!min-h-12 max-sm:!text-lg">
            {t('profile.save')}
          </Button3D>
          <Button3D variant="white" onClick={onClose} className="shrink-0">
            {t('common.cancel')}
          </Button3D>
        </div>
      </motion.div>
    </motion.div>,
  );
}
