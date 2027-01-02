import * as React from 'react';
import { ClayIcon, type ClayIconName, type ClayTone } from './ClayIcon';

/** Categories are saved with an emoji key, so old data keeps working. This draws it as clay (ADR-076). */
const CLAY_BY_EMOJI: Record<string, { name: ClayIconName; tone?: ClayTone }> = {
  '🍽': { name: 'bowl' },
  '🛒': { name: 'cart', tone: 'leaf' },
  '☕': { name: 'cup' },
  '🎉': { name: 'party' },
  '🐾': { name: 'paw' },
  '🚌': { name: 'bus' },
  '🎬': { name: 'film', tone: 'secondary' },
  '🏠': { name: 'home' },
  '👕': { name: 'shirt', tone: 'secondary' },
  '✨': { name: 'lipstick' },
  '💊': { name: 'pill' },
  '📚': { name: 'book' },
  '💡': { name: 'bulb' },
  '🎁': { name: 'gift' },
  '📦': { name: 'box' },
  '🛍': { name: 'bag' },
  '🎮': { name: 'gamepad' },
  '🏋': { name: 'dumbbell' },
  '✈': { name: 'plane' },
  '🎵': { name: 'music' },
  '🧾': { name: 'receipt' },
  '🏷': { name: 'tag' },
};

const clayFor = (icon: string) => CLAY_BY_EMOJI[icon.replace(/\uFE0F/g, '')];

/** Plain name of a category's icon, for screen readers. */
export const categoryIconName = (icon: string): string => clayFor(icon)?.name ?? icon;

interface CategoryIconProps {
  /** The emoji saved on the category. Unknown ones are the person's own choice and show as typed. */
  icon?: string | null;
  size?: number;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({ icon, size = 18, className }) => {
  if (!icon) return null;
  const clay = clayFor(icon);
  if (clay) return <ClayIcon {...clay} size={size} className={className} />;
  return (
    <span aria-hidden="true" className={className}>
      {icon}
    </span>
  );
};
