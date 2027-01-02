import { base64SpellingsOf } from './base64-spellings.js';
import { longestFirst } from './longest-first.js';
import { spellingsOf } from './redact.js';

/** A value and how a server may have written it back: URL, base64 in both alphabets, JSON. */
function echoesOf(secret: string): string[] {
    return [
        ...spellingsOf(secret),
        ...base64SpellingsOf(secret),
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
