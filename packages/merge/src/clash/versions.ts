import { extensionOf, type FileInput, movedApart } from '../file/merge-file.js';
import type { FilePart } from '../parts/file-part.js';
import { partsOfValues, readParts } from '../parts/read-parts.js';
import { isObject } from '../value/plain-object.js';
import { writtenOrder } from '../yaml/write-values.js';
import type { SomeUnits, ClashUnit } from './clash-units.js';
import { filled, fillHeld, type Gap } from './fill-held.js';
import { heldMerge, type HeldMerge } from './held-values.js';
import { type Near, nearRows } from './near-rows.js';
import { type Picks, textWith, valueWith } from './text-with.js';

/** The file read with the sides picked, and ours in every other unit. */
type Version = (picks: Picks) => FilePart[];

/** A version of the whole file, and one of only the rows around a unit where the file has them. */
export type Versions = { read: Version; near: Near };

type Maker = (
    input: FileInput,
    units: SomeUnits,
    held: HeldMerge | undefined,
) => Versions | undefined;

function noRows(): undefined {
    return undefined;
}

/** The long way: the file is written with those sides and read back. */
function writtenVersion(input: FileInput, units: readonly ClashUnit[]): Version {
    return (picks) => readParts(input.path, textWith(input, units, picks));
}

/** A document is one text, composed from its clashes with nothing merged again. */
function documentVersion(input: FileInput, [first]: SomeUnits): Versions {
    return {
        read: (picks) => readParts(input.path, String(valueWith(first, picks))),
        near: noRows,
    };
}

function unitsOfQuestion(byQuestion: Map<string, ClashUnit[]>, id: string): ClashUnit[] {
    return byQuestion.get(id) ?? [];
}

/** What fills each gap of the merged values: the value its units pick. */
function gapOf(units: readonly ClashUnit[]): Gap {
    const byQuestion = new Map<string, ClashUnit[]>();

    for (const unit of units) {
        const own = unitsOfQuestion(byQuestion, unit.conflict.id);

        own.push(unit);
        byQuestion.set(unit.conflict.id, own);
    }

    return (conflict) => {
        const own = unitsOfQuestion(byQuestion, conflict.id);
        // A text is composed once, from the stretches its units share, whatever clashes it has.
        const question = { conflict, text: own[0]?.text };

        return filled(
            own.map((unit) => unit.id),
            (picks) => valueWith(question, picks),
        );
    };
}

/** A file of values: merged once, then each version only fills what was picked. */
function valuesVersion(
    input: FileInput,
    units: readonly ClashUnit[],
    held: HeldMerge | undefined,
): Versions | undefined {
    if (held === undefined) {
        return undefined;
    }

    const values = fillHeld(held.template, gapOf(units));
    const written = writtenVersion(input, units);

    return {
        read: (picks) => {
            const file = writtenOrder(held.current, values.fill(picks));

            return isObject(file) ? partsOfValues(file) : written(picks);
        },
        near: nearRows(values),
    };
}

const MAKERS = new Map<string, Maker>([
    ['md', documentVersion],
    ['yaml', valuesVersion],
]);

/**
 * The values of a file merged once, for the only kind of file that is made of them, and only
 * where there is something to merge.
 */
export function heldValues(input: FileInput): HeldMerge | undefined {
    const merged = extensionOf(input.path) === 'yaml' && movedApart(input);

    return merged ? heldMerge(input) : undefined;
}

/**
 * How to read the file under any choice of sides without the cost of a merge for each one. A
 * question over the file as a whole has no places inside it, and takes the long way.
 */
export function versionsOf(
    input: FileInput,
    units: SomeUnits,
    held: HeldMerge | undefined,
): Versions {
    const whole = units.some(({ conflict }) => conflict.shape === 'file');
    const make = whole ? undefined : MAKERS.get(extensionOf(input.path));

    return make?.(input, units, held) ?? { read: writtenVersion(input, units), near: noRows };
}
