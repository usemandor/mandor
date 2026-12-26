import { longestFirst } from './longest-first.js';
import { spellingsOf } from './redact.js';

/** How many bytes go into one call: a call takes its arguments off the stack. */
const BYTES_PER_CALL = 32_768;

function base64Of(secret: string): string {
    const bytes = new TextEncoder().encode(secret);
    let binary = '';

    for (let at = 0; at < bytes.length; at += BYTES_PER_CALL) {
        binary += String.fromCharCode(...bytes.subarray(at, at + BYTES_PER_CALL));
    }

    return btoa(binary);
}

/** A value and how a server may have written it back: URL, base64 in both alphabets, JSON. */
function echoesOf(secret: string): string[] {
    const base64 = base64Of(secret);
    const unpadded = base64.replace(/=+$/u, '');

    return [
        ...spellingsOf(secret),
        base64,
        unpadded,
        unpadded.replaceAll('+', '-').replaceAll('/', '_'),
        JSON.stringify(secret).slice(1, -1),
    ];
}

/**
 * Every text a list of secrets is hidden by in what a server answered, when that answer is on its
 * way to a file others read. Unlike `spellingsToHide` it has no shortest value: a secret `123`
 * takes every `123` of the answer with it, the price of a value marked secret never reaching
 * anyone.
 */
export function answerSpellings(secrets: readonly string[]): string[] {
    return longestFirst(secrets.filter((secret) => secret !== '').flatMap(echoesOf));
}
