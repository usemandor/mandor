import {
    type ClashChunk,
    composeText,
    type Pick,
    type TextChunk,
    trimmed,
} from './compose-text.js';
import { isCleanJson, jsonCodeOf } from './json-text.js';

const SIDES = ['ours', 'theirs'] as const;

function marked(chunk: TextChunk, both: boolean): TextChunk {
    return 'lines' in chunk ? chunk : { ...chunk, json: { both } };
}

function reads(chunks: readonly TextChunk[], pickOf: (clash: number) => Pick): boolean {
    return isCleanJson(composeText(chunks, pickOf));
}

const OTHER = { ours: 'theirs', theirs: 'ours' } as const;

/**
 * The characters the checks of one text may compose and read, about a tenth of a second of them.
 * Past it what was not checked is not offered: a long body is asked about whole.
 */
const READ_BUDGET = 8_000_000;

function sizeOf(chunks: readonly TextChunk[]): number {
    const lines = chunks.flatMap((chunk) =>
        'lines' in chunk ? chunk.lines : [...chunk.ours, ...chunk.theirs],
    );

    return lines.reduce((size, line) => size + line.length + 1, 0);
}

/** How many more times a text may be composed and read; after that nothing reads. */
class Allowance {
    left: number;

    constructor(chunks: readonly TextChunk[]) {
        this.left = Math.floor(READ_BUDGET / Math.max(sizeOf(chunks), 1));
    }

    reads(chunks: readonly TextChunk[], pickOf: (clash: number) => Pick): boolean {
        this.left -= 1;

        return this.left >= 0 && reads(chunks, pickOf);
    }
}

/**
 * The chunks of two texts that are JSON, so their commas are set right when composed. Matched by
 * lines they can make a text that is no JSON or that says a key twice, without any clash or with
 * one side kept everywhere: then `whole`, the two texts as one clash, is what is asked.
 */
export function asJson(chunks: readonly TextChunk[], whole: readonly TextChunk[]): TextChunk[] {
    const json = chunks.map((chunk) => marked(chunk, false));
    const sound = SIDES.every((side) => reads(json, () => side));

    return sound ? json : whole.map((chunk) => marked(chunk, false));
}

function linesOfSide(chunks: readonly TextChunk[], side: 'ours' | 'theirs'): string[] {
    return composeText(chunks, () => side).split('\n');
}

/** A clash of JSON: where it stands among the chunks, and its number in the order they come. */
type Place = { at: number; clash: number; chunk: ClashChunk };

function jsonClashes(chunks: readonly TextChunk[]): Place[] {
    const found = chunks.flatMap((chunk, at) =>
        'lines' in chunk || chunk.json === undefined ? [] : [{ at, chunk }],
    );

    return found.map((place, clash) => ({ ...place, clash }));
}

/**
 * Picks that, with a side everywhere, make every two clashes meet in their four answers: a clash
 * takes the other side when the pass's bit of its number is set. Two passes a bit, not a clash.
 */
function mixes(clashes: number): ((clash: number) => Pick)[] {
    const bits = Math.ceil(Math.log2(Math.max(clashes, 1)));

    return Array.from({ length: bits }, (_, bit) => 2 ** bit).flatMap((bit) =>
        SIDES.map((rest) => (clash: number) => {
            return Math.floor(clash / bit) % 2 === 1 ? OTHER[rest] : rest;
        }),
    );
}

/**
 * Two clashes can break the text only together, one side kept in one and the other in the rest.
 * Then, or when there is no reading it all, the whole text is one clash: each side as it joins
 * with the other, which reads.
 */
function inAnyMix(chunks: readonly TextChunk[], allowance: Allowance): readonly TextChunk[] {
    const passes = mixes(jsonClashes(chunks).length);
    const sound =
        passes.length <= allowance.left &&
        passes.every((pickOf) => allowance.reads(chunks, pickOf));

    if (sound) {
        return chunks;
    }

    const whole = trimmed(linesOfSide(chunks, 'ours'), linesOfSide(chunks, 'theirs'));

    return whole.map((chunk) => marked(chunk, false));
}

/** The lines one side reads in these stretches, one after the other. */
function readAs(chunks: readonly TextChunk[], side: 'ours' | 'theirs'): string[] {
    return chunks.flatMap((chunk) => ('lines' in chunk ? chunk.lines : chunk[side]));
}

/** A clash with the stretches around it, which both wrote: it always stands between two. */
function stretchesAt(chunks: readonly TextChunk[], at: number): readonly TextChunk[] {
    return chunks.slice(at - 1, at + 2);
}

/** The chunks with the lines both wrote around a clash taken into each of its sides. */
function widened(chunks: readonly TextChunk[], { at, chunk }: Place): readonly TextChunk[] {
    const stretches = stretchesAt(chunks, at);
    const ours = readAs(stretches, 'ours');
    const theirs = readAs(stretches, 'theirs');

    return chunks.map((each, index) => {
        if (index === at) {
            return { ...chunk, json: { both: true }, ours, theirs };
        }

        return Math.abs(index - at) === 1 ? { lines: [] } : each;
    });
}

/** The clashes kept whole and the ones asked about, over one side in every other. */
function holds(
    chunks: readonly TextChunk[],
    both: ReadonlySet<number>,
    allowance: Allowance,
): boolean {
    return SIDES.every((rest) =>
        allowance.reads(chunks, (clash) => (both.has(clash) ? 'both' : rest)),
    );
}

/** What has been found to keep both, and what may still be read to find more. */
type Search = { chunks: readonly TextChunk[]; both: ReadonlySet<number>; allowance: Allowance };

/**
 * The ways of keeping both in the wanted clashes: as they are and, for one alone, with the lines
 * around it said once for each side.
 */
function waysOf(
    chunks: readonly TextChunk[],
    only: Place,
    more: readonly Place[],
): (readonly TextChunk[])[] {
    const wanted = new Set([only, ...more].map((place) => place.at));
    const narrow = chunks.map((chunk, at) => (wanted.has(at) ? marked(chunk, true) : chunk));

    return more.length === 0 ? [narrow, widened(narrow, only)] : [narrow];
}

/** Offers both in the wanted clashes, all at once while that reads, and else half by half. */
function offer(search: Search, wanted: readonly Place[]): void {
    const [only, ...more] = wanted;

    if (only === undefined) {
        return;
    }

    const both = new Set([...search.both, ...wanted.map((place) => place.clash)]);
    const ways = waysOf(search.chunks, only, more);
    const found = ways.find((way) => holds(way, both, search.allowance));

    if (found !== undefined) {
        search.chunks = found;
        search.both = both;

        return;
    }

    if (more.length > 0) {
        const half = Math.ceil(wanted.length / 2);

        offer(search, wanted.slice(0, half));
        offer(search, wanted.slice(half));
    }
}

/** A key, as written: a text a colon follows. */
const KEYS = /"(?:[^"\\\n]|\\.)*"(?=\s*:)/gu;

const BRACKETS = /[{}[\]]/u;

/**
 * Whether both sides name one key with no bracket, in them or around them, that could put the two
 * in different objects.
 */
function namesOneKey(clash: ClashChunk, around: string): boolean {
    const mine = jsonCodeOf(clash.ours.join('\n'));
    const other = jsonCodeOf(clash.theirs.join('\n'));
    const keys = new Set(mine.match(KEYS));

    return (
        !BRACKETS.test(mine + other + jsonCodeOf(around)) &&
        (other.match(KEYS) ?? []).some((key) => keys.has(key))
    );
}

/** Whether keeping both of a clash is worth reading: two sides, not plainly naming a key twice. */
function mayKeepBoth(chunks: readonly TextChunk[], { at, chunk }: Place): boolean {
    if (chunk.ours.length * chunk.theirs.length === 0) {
        return false;
    }

    const beside = stretchesAt(chunks, at).filter((each) => each !== chunk);

    return !namesOneKey(chunk, readAs(beside, 'ours').join('\n'));
}

/**
 * Says in which clashes of a JSON text the two sides may be kept: where the text still reads and
 * no object says a key twice. Chunks of any other text come back as they are.
 */
export function offeringBoth(chunks: readonly TextChunk[]): readonly TextChunk[] {
    const allowance = new Allowance(chunks);
    const search: Search = { chunks: inAnyMix(chunks, allowance), both: new Set(), allowance };
    const wanted = jsonClashes(search.chunks).filter((place) => mayKeepBoth(search.chunks, place));

    offer(search, wanted);

    return search.chunks;
}
