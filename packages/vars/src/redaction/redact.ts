import { encodeQueryName, encodeQueryValue, typedUrlText } from '@mandor/schema';

import { encodeMarkedPathValue, encodePathValue } from '../path/path-value-text.js';
import { trimHeaderValue } from '../resolution/trim-header-value.js';
import { longestFirst } from './longest-first.js';
import { tooShortToHide } from './too-short-to-hide.js';

/** What stands where a secret was. One fixed marker, so a reader knows what happened. */
export const REDACTED = '[redacted]';

/**
 * A secret sent as typed, encoding off: what the URL parser itself encodes in a query and in a
 * path. A path resolves its dot segments, which leaves a shorter text that is no spelling of it.
 */
function parsedSpellingsOf(secret: string): string[] {
    const url = new URL('http://redact.invalid');

    url.search = `?${typedUrlText(secret)}`;
    url.pathname = typedUrlText(secret);

    return [url.search.slice(1), url.pathname.slice(1)].filter(
        (spelling) => spelling.length >= secret.length,
    );
}

/**
 * The spellings a secret takes inside a URL, longest first: the value as the keychain keeps it,
 * as a header carries it, without the whitespace around it, whole as `encodeURIComponent` writes
 * it, as a literal query value (`URLSearchParams`, where a space is `+`), as the name or the value
 * of a query row writes it, as a path parameter does, one of a label or a matrix too, and as it
 * leaves typed. A shorter spelling
 * can be a piece of a longer one, so the longest goes first and the shorter finds nothing left of
 * it to eat.
 */
export function spellingsOf(secret: string): string[] {
    const asQuery = new URLSearchParams([['', secret]]).toString().slice(1);
    const asName = encodeQueryName(secret);
    const asValue = encodeQueryValue(secret);
    const spellings = [
        secret,
        trimHeaderValue(secret),
        encodeURIComponent(secret),
        asQuery,
        asName,
        asValue,
        encodePathValue(secret),
        encodeMarkedPathValue(secret),
        ...parsedSpellingsOf(secret),
    ];

    // A value of whitespace alone has nothing left to look for once trimmed.
    return longestFirst(spellings.filter((spelling) => spelling !== ''));
}

/**
 * Every text a list of secrets is hidden by: the spellings of each value long enough to hide, the
 * longest of all first, since one value can be the start of another. A value under the threshold
 * is left out: see `tooShortToHide`. Worked out once for a list, so a tree of many texts is
 * searched without spelling every secret again for each one.
 */
export function spellingsToHide(secrets: readonly string[]): string[] {
    return longestFirst(secrets.filter((secret) => !tooShortToHide(secret)).flatMap(spellingsOf));
}

/**
 * Replaces each spelling in the text with the marker, in the order given. The substitution is
 * literal —`split` and `join`, never a pattern built from the value— because a token carrying
 * `(` or `.` would otherwise decide what the pattern matches, which is the opposite of hiding it.
 */
export function redactSpellings(text: string, spellings: readonly string[]): string {
    let redacted = text;

    for (const spelling of spellings) {
        if (redacted.includes(spelling)) {
            redacted = redacted.split(spelling).join(REDACTED);
        }
    }

    return redacted;
}

/** Replaces every secret value in the text with the marker, in the spellings of a URL. */
export function redact(text: string, secrets: readonly string[]): string {
    return redactSpellings(text, spellingsToHide(secrets));
}
