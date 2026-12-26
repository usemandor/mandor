import { formatNumber } from './format-number.js';

/**
 * A duration the way a person reads it: milliseconds until a second, then seconds with one
 * decimal. A `fewest` of zero drops the decimal that says nothing, as in a wait of «5 s».
 */
export function formatDuration(ms: number, language: string, fewest = 1): string {
    return ms < 1000
        ? `${formatNumber(Math.round(ms), language)} ms`
        : `${formatNumber(ms / 1000, language, 1, fewest)} s`;
}
