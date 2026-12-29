export function formatCompactCoins(amount: number | undefined | null): string {
  const n = Math.max(0, Math.floor(Number(amount) || 0));
  if (n < 100_000) return n.toLocaleString();

  const units = [
    { value: 1e15, suffix: 'Q' },
    { value: 1e12, suffix: 'T' },
    { value: 1e9, suffix: 'B' },
    { value: 1e6, suffix: 'M' },
    { value: 1e3, suffix: 'K' },
  ];

  for (const unit of units) {
    if (n >= unit.value) {
      const scaled = n / unit.value;
      const decimals = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
      const raw = scaled.toFixed(decimals);
      const formatted = raw.includes('.')
        ? raw.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '')
        : raw;
      return `${formatted}${unit.suffix}`;
    }
  }

  return n.toLocaleString();
}
