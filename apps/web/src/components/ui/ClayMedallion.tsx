import * as React from 'react';
import { cn } from '../../lib/cn';
import { CategoryIcon } from './CategoryIcon';
import { ClayIcon, type ClayIconName, type ClayTone } from './ClayIcon';

interface MedallionProps {
  size?: number;
  /** Any CSS color. Defaults to the theme's soft accent. */
  color?: string;
  square?: boolean;
  className?: string;
}

const shell = ({ size = 40, color, square, className }: MedallionProps) => ({
  className: cn('at-medallion', square && 'at-medallion--square', className),
  style: { '--medallion': `${size}px`, ...(color && { '--cat': color }) } as React.CSSProperties,
});

/** A clay icon on a pastel enamel disc: spaces, card headers and empty spots (ADR-082). */
export const ClayMedallion: React.FC<MedallionProps & { icon: ClayIconName; tone?: ClayTone }> = ({
  icon,
  tone,
  ...rest
}) => (
  <span aria-hidden="true" {...shell(rest)}>
    <ClayIcon name={icon} tone={tone} size={Math.round((rest.size ?? 40) * 0.64)} />
  </span>
);

/** Category names whose medallion has its own theme token. Anything else keeps its saved color. */
const TOKEN_BY_NAME: ReadonlyArray<[RegExp, string]> = [
  [/^grocer/i, 'groceries'],
  [/^food/i, 'food'],
  [/^transport/i, 'transport'],
  [/^(education|school)/i, 'school'],
  [/^(load|bills|utilit)/i, 'bills'],
  [/^(beauty|personal care)/i, 'care'],
  [/^(culture|fun|entertainment)/i, 'fun'],
  [/^health/i, 'health'],
  [/^other/i, 'other'],
];

/** Groceries sit under Food and borrow its bowl, so they get a cart. An icon picked by hand stays. */
const categoryEmoji = (name: string, saved?: string | null) =>
  /^grocer/i.test(name) && (!saved || saved.startsWith('🍽')) ? '🛒' : saved || '📦';

const categoryColor = (name: string, saved?: string) => {
  const token = TOKEN_BY_NAME.find(([pattern]) => pattern.test(name))?.[1];
  return token ? `var(--cat-${token})` : saved;
};

/** An expense category's medallion. The name is always written beside it. */
export const CategoryMedallion: React.FC<
  Omit<MedallionProps, 'color'> & { icon?: string | null; name: string; color?: string }
> = ({ icon, name, color, ...rest }) => (
  <span aria-hidden="true" {...shell({ ...rest, color: categoryColor(name, color) })}>
    <CategoryIcon icon={categoryEmoji(name, icon)} size={Math.round((rest.size ?? 40) * 0.62)} />
  </span>
);
