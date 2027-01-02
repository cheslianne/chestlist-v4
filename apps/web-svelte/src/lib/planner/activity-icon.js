/** The first match wins, so the more exact words come first. */
const ICONS = [
  [/water|drink|hydrat|glass/, 'drop'],
  [/breakfast|lunch|dinner|meal|food|eat|snack|cook/, 'bowl'],
  [/coffee|tea|break/, 'cup'],
  [/study|school|class|read|\bbooks?\b|exam|thesis|capstone|homework/, 'book'],
  [/workout|gym|walk|run|exercise|stretch|yoga/, 'dumbbell'],
  [/sleep|nap|bed|wind down/, 'moon'],
  [/wake|morning|routine/, 'sun'],
  [/money|budget|pay|bill|bank|expense|allowance|save|saving/, 'coin'],
  [/shop|grocer|errand|buy/, 'cart'],
  [/clean|chore|laundry|home|house/, 'home'],
  [/commute|travel|bus|jeep|train/, 'bus'],
  [/church|pray|family|friend|call|date/, 'heart'],
  [/skin|self-care|bath|shower/, 'drop'],
  [/write|journal|diary|note/, 'pencil'],
  [/work|meeting/, 'folder'],
];

/** A clay icon for a task or block, from its category and title. */
export function activityIcon({ category, title }) {
  const text = `${category ?? ''} ${title}`.toLowerCase();
  return ICONS.find(([words]) => words.test(text))?.[1] ?? 'calendar';
}
