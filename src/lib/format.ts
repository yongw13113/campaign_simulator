const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export const fmtCount = (n: number) => (Math.abs(n) >= 10_000 ? compact.format(n) : whole.format(n));

export function fmtMoney(n: number) {
  if (Math.abs(n) >= 10_000) return `$${compact.format(n)}`;
  const d = Math.abs(n) < 100 ? 2 : 0;
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
}

export const fmtPct = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`;
export const fmtHour = (h: number) => `${String(h).padStart(2, '0')}:00`;
