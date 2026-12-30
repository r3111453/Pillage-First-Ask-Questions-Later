// Only the narrow day/hour/minute/second format used by app/utils/time.
// Keep the native implementation (including locale punctuation) when available.
export const GameDurationFormat = Intl.DurationFormat ?? class {
  constructor(locale) {
    this.units = ['day', 'hour', 'minute', 'second'].map(unit => [
      unit, new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'narrow' }),
    ]);
  }

  resolvedOptions() {
    return this.units[0][1].resolvedOptions();
  }

  formatToParts(duration) {
    const parts = [];
    for (const [unit, formatter] of this.units) {
      const value = duration[unit + 's'] ?? 0;
      if (!value && unit !== 'second') continue;
      if (parts.length) parts.push({ type: 'literal', value: ' ' });
      parts.push({ type: 'unit', unit, value: formatter.format(value) });
    }
    return parts;
  }

  format(duration) {
    return this.formatToParts(duration).map(part => part.value).join('');
  }
};

// The API runs in a module worker, outside the window's JavaScript realm.
export const groupRoutes = Map.groupBy ?? function (items, keyOf) {
  const groups = new Map();
  let index = 0;
  for (const item of items) {
    const key = keyOf(item, index++);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return groups;
};
