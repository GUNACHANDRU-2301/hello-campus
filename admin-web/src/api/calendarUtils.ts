export function getMonthBounds(ym: string): {
  readonly from: string;
  readonly to: string;
  readonly dates: readonly string[];
} {
  const [yStr, mStr] = ym.split("-");
  const year = Number(yStr) || 2026;
  const monthIdx = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  const lastDay = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const mm = String(monthIdx + 1).padStart(2, "0");
  const dates = Array.from({ length: lastDay }, (_, i) => {
    const dd = String(i + 1).padStart(2, "0");
    return `${year}-${mm}-${dd}`;
  });
  return { from: dates[0]!, to: dates[dates.length - 1]!, dates };
}

export function shiftMonth(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split("-");
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
