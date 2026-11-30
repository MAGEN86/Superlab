import { motion, type HTMLMotionProps } from 'framer-motion';

const VARIANTS = {
  yellow: 'bg-lab-yellow text-lab-ink',
  purple: 'bg-lab-purple text-white',
  pink: 'bg-lab-pink text-white',
  green: 'bg-lab-green text-white',
  sky: 'bg-lab-sky text-lab-ink',
  white: 'bg-white text-lab-ink',
  orange: 'bg-lab-orange text-lab-ink',
} as const;

export type ButtonVariant = keyof typeof VARIANTS;

interface Button3DProps extends HTMLMotionProps<'button'> {
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
}

/**
 * Pressable comic button: 3D shadow that flattens on press + spring tap scale.
 * Sizes (one scale for the whole app): md = 48px phones / 52px bigger screens; lg = the main action of a screen
 * (52px / 56px, a little bigger text) – never huge.
 */
export function Button3D({ variant = 'yellow', size = 'md', className = '', type = 'button', ...rest }: Button3DProps) {
  const sizeClass = size === 'lg' ? 'min-h-[52px] px-5 text-lg sm:min-h-14 sm:px-6 sm:text-xl' : '';
  return (
    <motion.button
      type={type}
      whileHover={rest.disabled ? undefined : { scale: 1.03 }}
      whileTap={rest.disabled ? undefined : { scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className={`btn-3d ${VARIANTS[variant]} ${sizeClass} ${className}`}
      {...rest}
    />
  );
}
