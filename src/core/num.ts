/**
 * Points for display: full below 10,000 (9,999), then 3 significant digits with a suffix,
 * truncated (never rounded up, so it never shows more than you have): 12.3K, 450K, 1.00B, 2.34T.
 */
export function short(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  const a = Math.abs(n);
  if (a < 10_000) return Math.trunc(n).toLocaleString('en-US');
  const units: [number, string][] = [
    [1e12, 'T'],
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ];
  const [v, u] = units.find(([x]) => a >= x)!;
  const x = a / v;
  const d = x >= 100 ? 0 : x >= 10 ? 1 : 2;
  const t = Math.trunc(x * 10 ** d + 1e-9) / 10 ** d;
  return `${n < 0 ? '-' : ''}${t.toFixed(d)}${u}`;
}
