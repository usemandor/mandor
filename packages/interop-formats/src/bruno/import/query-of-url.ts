import { writtenPairOf } from '@mandor/interop-core';
import { encodeQueryPairTemplate, readQueryText } from '@mandor/schema';

import type { BrunoRow, BrunoSettings } from '../document/bruno-tree.js';

export type UrlQuery = { url: string; rows: BrunoRow[] };

function pairOf(part: string): BrunoRow {
    const { key, value, bare } = writtenPairOf(part);

    return { name: key, value, description: '', disabled: false, ...(bare ? { bare } : {}) };
}

type Matches = (row: BrunoRow, pair: BrunoRow) => boolean;

/** The rows while the pairs of the url claim them: which are taken, and how each reads now. */
type Claim = { listed: readonly BrunoRow[]; rows: BrunoRow[]; taken: Set<number> };

function spelledAlike(row: BrunoRow, pair: BrunoRow): boolean {
    return !row.disabled && row.name === pair.name && row.value === pair.value;
}

/** Whether the list says the url's text: both read the same, or the list holds it decoded. */
function sameText(listed: string, written: string): boolean {
    const read = readQueryText(written);

    return listed === read || readQueryText(listed) === read;
}

function says(row: BrunoRow, pair: BrunoRow): boolean {
    return !row.disabled && sameText(row.name, pair.name) && sameText(row.value, pair.value);
}

/** The listed row as Bruno sends it: spelled as the url, unless its own text sends those bytes. */
function asInUrl(row: BrunoRow, pair: BrunoRow): BrunoRow {
    const bare = pair.bare === true;
    const sent = encodeQueryPairTemplate(row.name, bare && row.value === '' ? null : row.value);
    const same = sent === (bare ? pair.name : `${pair.name}=${pair.value}`);
    const spelled = same ? row : { ...row, name: pair.name, value: pair.value };

    return bare ? { ...spelled, bare } : spelled;
}

/** Whether `pair` found a row nobody had taken, and took it. */
function claimed(claim: Claim, pair: BrunoRow, matches: Matches): boolean {
    const at = claim.listed.findIndex(
        (row, index) => !claim.taken.has(index) && matches(row, pair),
    );
    const row = claim.listed[at];

    if (row === undefined) {
        return false;
    }

    claim.taken.add(at);
    claim.rows[at] = asInUrl(row, pair);

    return true;
}

/** Each pair of the url takes one listed row, those spelled alike first; the rest are added. */
function mergedRows(listed: readonly BrunoRow[], written: readonly BrunoRow[]): BrunoRow[] {
    const claim: Claim = { listed, rows: [...listed], taken: new Set() };
    const unspelled = written.filter((pair) => !claimed(claim, pair, spelledAlike));
    const missing = unspelled.filter((pair) => !claimed(claim, pair, says));

    return [...claim.rows, ...missing];
}

/** With `encodeUrl` on, Bruno sends a `+` of the query as `%2B`: the row that says so. */
function plusAsSent(row: BrunoRow): BrunoRow {
    return {
        ...row,
        name: row.name.replaceAll('+', '%2B'),
        value: row.value.replaceAll('+', '%2B'),
    };
}

function sentBy(settings: BrunoSettings | undefined, rows: BrunoRow[]): BrunoRow[] {
    return settings?.encodeUrl === true ? rows.map(plusAsSent) : rows;
}

/**
 * Bruno keeps the query inside the url and lists it again as parameters. Mandor keeps the url
 * without it, so the rows are the listed ones plus whatever the url holds that no enabled row
 * already says. Bruno sends the url: its spelling is the one the rows keep.
 */
export function queryOfUrl(
    url: string,
    rows: readonly BrunoRow[],
    settings?: BrunoSettings,
): UrlQuery {
    const cut = url.indexOf('?');

    if (cut < 0) {
        return { url, rows: sentBy(settings, [...rows]) };
    }

    const written = url
        .slice(cut + 1)
        .split('&')
        .filter((part) => part !== '')
        .map(pairOf);

    return { url: url.slice(0, cut), rows: sentBy(settings, mergedRows(rows, written)) };
}
