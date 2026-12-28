import { randomBelow } from './random-below.js';

const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
/** Only the marks a URL carries as written and JSON needs no escape for. */
const MARKS = '!*-_.';
const DEMANDS = [LOWER, UPPER, DIGITS, MARKS];
const ALPHABET = DEMANDS.join('');

function anyOf(characters: string): string {
    return characters.charAt(randomBelow(characters.length));
}

/** Sixteen characters with a lower, an upper, a digit and a mark at least. */
export function dynamicPassword(): string {
    const password = Array.from({ length: 12 }, () => anyOf(ALPHABET));

    for (const demand of DEMANDS) {
        password.splice(randomBelow(password.length + 1), 0, anyOf(demand));
    }

    return password.join('');
}
