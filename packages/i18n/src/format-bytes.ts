import { formatNumber } from './format-number.js';

const UNITS = ['kB', 'MB', 'GB'];

/** From here on one decimal writes a thousand, which is one of the next unit. */
const READS_AS_THOUSAND = 999.95;

/**
 * A size in thousands, as a network speaks of it, so 3100 bytes read `3.1 kB`. The number is
 * written the way the language writes it; the unit is the symbol every language reads.
 */
export function formatBytes(bytes: number, language: string): string {
    let value = bytes / 1000;
    let unit = 0;

    if (bytes < 1000) {
        return `${formatNumber(bytes, language)} B`;
    }

    while (value >= READS_AS_THOUSAND && unit < UNITS.length - 1) {
        value /= 1000;
        unit += 1;
    }

    return `${formatNumber(value, language, 1)} ${UNITS[unit] ?? 'GB'}`;
}
