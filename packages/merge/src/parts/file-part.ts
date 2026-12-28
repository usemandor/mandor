/** A line as a person reads it. A secret line says whose value it is and keeps the value out. */
export type PartLine = { text: string; secret?: true };

/** One part of a file: `url`, `headers`, `body`… named after the key of the file that holds it. */
export type FilePart = { name: string; lines: PartLine[] };
