import type { ChangeDiffPart, ChangeDiffRow } from '@mandor/ipc';

/** One line of a difference as it is drawn: the whole of it is flat, so only what shows is painted. */
export type DiffEntry =
    { kind: 'part'; key: string; name: string } | { kind: 'line'; key: string; row: ChangeDiffRow };

/** The parts that have lines, each under its name when it has one. */
export function diffEntries(parts: readonly ChangeDiffPart[]): DiffEntry[] {
    return parts.flatMap(({ name, rows }, part) => {
        const lines: DiffEntry[] = rows.map((row, at) => ({
            kind: 'line',
            key: `${String(part)}:${String(at)}`,
            row,
        }));

        if (name === '' || lines.length === 0) {
            return lines;
        }

        return [{ kind: 'part', key: `part:${String(part)}`, name }, ...lines];
    });
}
