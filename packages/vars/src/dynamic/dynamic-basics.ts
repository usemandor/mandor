import { pickOne, randomBelow } from './random-below.js';

const ALPHANUMERIC = 'abcdefghijklmnopqrstuvwxyz0123456789';

export function dynamicBoolean(): string {
    return pickOne(['true', 'false']);
}

export function dynamicHexColor(): string {
    return `#${randomBelow(0x1000000).toString(16).padStart(6, '0')}`;
}

export function dynamicAlphaNumeric(): string {
    return ALPHANUMERIC.charAt(randomBelow(ALPHANUMERIC.length));
}

/** An amount between 4.99 and 999.99, with its two decimals. */
export function dynamicPrice(): string {
    return ((499 + randomBelow(99_501)) / 100).toFixed(2);
}
