import type { FilePart, PartLine } from '../parts/file-part.js';
import type { Mark } from '../parts/mark-of.js';

/** A line of one side of a clash, with what differs from the line across marked. */
export type ClashLine = PartLine & { mark?: Mark };

/** A line both will have, or a place where a side has to be picked. */
export type ClashRow =
    | { line: PartLine; merged?: true }
    | { units: string[]; ours: ClashLine[]; theirs: ClashLine[]; canBoth: boolean };

export type ClashPart = { name: string; rows: ClashRow[] };

/** A file in conflict as a person reads it. */
export type ClashReading = {
    /** Set when one side deleted the file and the other changed it: the side that deleted. */
    gone?: 'ours' | 'theirs';
    parts: ClashPart[];
    /** What there is to answer, with what each one asks, to tell when it is asking something else. */
    units: { id: string; asks: string }[];
    /** The file as it will be written with the sides picked so far, ours where nothing is picked. */
    result: FilePart[];
};
