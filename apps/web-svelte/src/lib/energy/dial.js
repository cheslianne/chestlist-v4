const DAY = 24 * 60;

export const toMinute = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

/** Where a minute of the day sits on a 24-hour dial with midnight on top. */
export function dialPoint(minute, radius, center = 100) {
  const angle = (minute / DAY) * 2 * Math.PI - Math.PI / 2;
  return {
    x: Math.round((center + radius * Math.cos(angle)) * 100) / 100,
    y: Math.round((center + radius * Math.sin(angle)) * 100) / 100,
  };
}

/** The SVG arc from one time to another, clockwise and past midnight when needed. */
export function dialArc(from, to, radius, center = 100) {
  const start = dialPoint(from, radius, center);
  const end = dialPoint(to, radius, center);
  const isLong = (to - from + DAY) % DAY > DAY / 2;
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${isLong ? 1 : 0} 1 ${end.x} ${end.y}`;
}
