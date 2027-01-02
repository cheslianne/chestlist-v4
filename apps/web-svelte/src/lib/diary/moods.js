/** The ten diary moods, each with its bunny sticker and the color of its dot (ADR-087). */
export const DIARY_MOODS = [
  { mood: 'Happy', sticker: 'happy', color: '#E2AE1C' },
  { mood: 'Calm', sticker: 'normal', color: '#3F9A6C' },
  { mood: 'Excited', sticker: 'excited', color: '#E07A30' },
  { mood: 'Grateful', sticker: 'happy', color: '#D45D74' },
  { mood: 'Inspired', sticker: 'productive', color: '#8A67C4' },
  { mood: 'Tired', sticker: 'tired', color: '#958B80' },
  { mood: 'Anxious', sticker: 'nervous', color: '#4A86CF' },
  { mood: 'Sad', sticker: 'sad', color: '#5868C9' },
  { mood: 'Frustrated', sticker: 'annoyed', color: '#CF4444' },
  { mood: 'Yearning', sticker: 'stressed', color: '#B05E9C' },
];

/** The set has 11 check-in moods, so two diary moods share a bunny. */
export const DIARY_MOOD_STICKERS = Object.fromEntries(DIARY_MOODS.map((m) => [m.mood, m.sticker]));
export const DIARY_MOOD_COLORS = Object.fromEntries(DIARY_MOODS.map((m) => [m.mood, m.color]));

/** English and Tagalog words that point to a mood. Read on this device only. */
const MOOD_RULES = [
  {
    mood: 'Tired',
    emojis: ['😴', '🥱'],
    patterns: [
      /\b(?:tired|exhausted|heavy|sleepy|drained|weary|fatigue|fatigued|burnout|drowsy|boring|bored|pagod|napagod|nakakapagod|antok|inaantok|nakakabagot|mabigat|bigat)\b/gi,
      /\bburn(?:ed|t)\s+out\b/gi,
    ],
  },
  {
    mood: 'Happy',
    emojis: ['😊', '😄'],
    patterns: [
      /\b(?:happy|smile|smiling|joy|joyful|fun|love|loved|delight|delighted|wonderful|glad|cheerful|masaya|saya|yehey)\b/gi,
    ],
  },
  {
    mood: 'Sad',
    emojis: ['😢', '😭'],
    patterns: [
      /\b(?:sad|cry|crying|cried|tears|gloomy|lonely|heartbroken|hurt|unhappy|miserable|malungkot|lungkot|iyak|umiiyak|naiiyak)\b/gi,
    ],
  },
  {
    mood: 'Frustrated',
    emojis: ['😠', '😡'],
    patterns: [
      /\b(?:frustrated|frustrating|annoyed|annoying|angry|mad|furious|unfair|irritated|ugh|galit|nagagalit|inis|naiinis|nakakainis|badtrip|bwisit)\b/gi,
      /\bbad\s+trip\b/gi,
    ],
  },
  {
    mood: 'Anxious',
    emojis: ['😰', '😨'],
    patterns: [
      /\b(?:anxious|anxiety|nervous|worried|worry|stress|stressed|stressful|fear|scared|panic|panicking|uneasy|overwhelmed|kinakabahan|kaba|nag-aalala|takot|natatakot)\b/gi,
    ],
  },
  {
    mood: 'Grateful',
    emojis: ['🥰'],
    patterns: [
      /\b(?:grateful|thank|thanks|thankful|blessed|appreciate|appreciated|relief|relieved|salamat)\b/gi,
    ],
  },
  {
    mood: 'Excited',
    emojis: ['🎉'],
    patterns: [
      /\b(?:excited|hype|hyped|yay|celebrate|celebrating|won|party|thrilled|omg|pumped|eager)\b/gi,
      /\bcan'?t\s+wait\b/gi,
    ],
  },
  {
    mood: 'Inspired',
    emojis: ['✨'],
    patterns: [
      /\b(?:inspired|inspire|inspiring|motivated|motivate|proud|dream|creative|determined|ambitious|idea|ideas)\b/gi,
    ],
  },
  {
    mood: 'Calm',
    emojis: ['😌'],
    patterns: [
      /\b(?:calm|peaceful|quiet|peace|relax|relaxed|relaxing|breathe|chill|rest|resting|serene|gentle|kalma|payapa)\b/gi,
    ],
  },
  {
    mood: 'Yearning',
    emojis: ['🥺', '💭'],
    patterns: [
      /\b(?:miss\s+na\s+kita|sana\s+n?andito\s+ka|miss|missing|missed|namiss|hinahanap|longing|nostalgic|nostalgia|homesick|yearning|yearn)\b/gi,
    ],
  },
];

/** Every place in the text where this mood shows. */
function findHits({ emojis, patterns }, text) {
  const words = patterns.flatMap((pattern) => [...text.matchAll(pattern)].map((hit) => hit.index));
  const faces = emojis.flatMap((emoji) => {
    const at = [];
    for (let i = text.indexOf(emoji); i !== -1; i = text.indexOf(emoji, i + emoji.length))
      at.push(i);
    return at;
  });
  return [...words, ...faces];
}

/** A simple guess: the mood with the most words wins, and the later one if they are equal. */
export function estimateMood(text) {
  let best = { mood: 'Calm', count: 0, last: -1 };
  for (const rule of MOOD_RULES) {
    const hits = findHits(rule, text);
    const last = Math.max(-1, ...hits);
    if (
      hits.length > best.count ||
      (hits.length === best.count && hits.length > 0 && last > best.last)
    ) {
      best = { mood: rule.mood, count: hits.length, last };
    }
  }
  return best.mood;
}

export const countWords = (text) => text.trim().split(/\s+/).filter(Boolean).length;

/** A short fingerprint, to know if an entry changed since its mood was read. */
export function hashText(text) {
  let hash = 2166136261;
  for (const unit of text.trim().split('')) {
    hash ^= unit.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}
