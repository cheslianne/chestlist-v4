/** What the profile stores for each music language. */
export const SONG_LANGUAGES = [
  { value: 'All', label: 'Global mix', stored: 'all' },
  { value: 'OPM', label: 'OPM', stored: 'opm' },
  { value: 'Western', label: 'English', stored: 'western' },
  { value: 'Korean', label: 'Korean', stored: 'korean' },
  { value: 'Chinese', label: 'Chinese', stored: 'chinese' },
  { value: 'Japanese', label: 'Japanese', stored: 'japanese' },
];

/** 'mixed' is an older value that means the same as every language. */
export const fromStored = (stored) =>
  SONG_LANGUAGES.find((language) => language.stored === stored)?.value ?? 'All';
export const toStored = (value) =>
  SONG_LANGUAGES.find((language) => language.value === value)?.stored ?? 'all';
