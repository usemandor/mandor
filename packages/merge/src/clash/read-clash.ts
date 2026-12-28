import { mergeFile, type FileInput } from '../file/merge-file.js';
import type { FilePart } from '../parts/file-part.js';
import { readParts } from '../parts/read-parts.js';
import { clashParts } from './clash-parts.js';
import type { ClashPart, ClashReading } from './clash-reading.js';
import { someUnitsOf, type ClashUnit } from './clash-units.js';
import type { Picks } from './text-with.js';
import { heldValues, versionsOf } from './versions.js';

/** What a file says of itself for the app: the page already heads it with its name. */
const IDENTITY = new Set(['kind', 'id', 'name']);

/** A part of identity nobody is asked about and nothing joined into says nothing to a person. */
function isQuiet({ name, rows }: ClashPart): boolean {
    return IDENTITY.has(name) && rows.every((row) => 'line' in row && row.merged !== true);
}

/** The side that deleted the file the other one changed, when that is the question. */
function goneSide(input: FileInput, units: readonly ClashUnit[]): 'ours' | 'theirs' | undefined {
    if (units[0]?.conflict.shape !== 'file') {
        return undefined;
    }

    const sides = ['ours', 'theirs'] as const;

    return sides.find((side) => input[side] === null);
}

/** The file that is left, as it reads: what keeping it would keep. */
function leftOf(input: FileInput): ClashPart[] {
    const parts = readParts(input.path, input.ours ?? input.theirs);

    return parts.map(({ name, lines }) => ({ name, rows: lines.map((line) => ({ line })) }));
}

/** A file in conflict read once: what does not change with a pick, and what does. */
export type OpenedClash = Omit<ClashReading, 'result'> & {
    /** The file as it will be written with these sides, ours where nothing is picked. */
    resultOf: (picks: Picks) => FilePart[];
};

/**
 * A file in conflict, for a person: its parts with every place to answer. Nothing when the three
 * texts leave nothing to ask.
 */
export function openClash(input: FileInput): OpenedClash | undefined {
    const held = heldValues(input);
    const units = someUnitsOf((held ?? mergeFile(input)).conflicts);

    if (units === undefined) {
        return undefined;
    }

    const versions = versionsOf(input, units, held);
    const gone = goneSide(input, units);
    const parts = gone === undefined ? clashParts(input, units, versions) : leftOf(input);
    const quiet = new Set(parts.filter(isQuiet).map((part) => part.name));
    // The opened file is kept while it is answered: only what each answer needs stays with it.
    const { read } = versions;
    const shown = parts.filter((part) => !quiet.has(part.name) && part.rows.length > 0);

    return {
        ...(gone === undefined ? {} : { gone }),
        parts: shown,
        units: units.map(({ id, asks }) => ({ id, asks })),
        resultOf: (picks) =>
            read(picks).filter((part) => !quiet.has(part.name) && part.lines.length > 0),
    };
}

/** The file opened, with the result of the sides picked so far. */
export function readClash(input: FileInput, picks: Picks = {}): ClashReading | undefined {
    const opened = openClash(input);

    if (opened === undefined) {
        return undefined;
    }

    const { resultOf, ...reading } = opened;

    return { ...reading, result: resultOf(picks) };
}
