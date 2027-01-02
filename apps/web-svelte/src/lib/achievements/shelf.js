/** The clay icon that stands on the shelf for each kind. */
export const KIND_ICONS = {
  certificate: 'note',
  course: 'cap',
  milestone: 'star',
  award: 'trophy',
  other: 'medal',
};

/** One shelf per year, newest first, each with its newest achievement first. */
export function byYear(achievements) {
  const sorted = [...achievements].sort((a, b) => b.achievedOn.localeCompare(a.achievedOn));
  return [...Map.groupBy(sorted, (item) => item.achievedOn.slice(0, 4))].map(([year, items]) => ({
    year,
    items,
  }));
}
