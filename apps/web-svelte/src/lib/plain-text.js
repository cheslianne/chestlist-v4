/** Sentences shared with the older app use dashes and middle dots. This one writes them with commas. */
export const plainText = (text) => text?.replaceAll(' — ', ', ').replaceAll(' · ', ', ') ?? '';
