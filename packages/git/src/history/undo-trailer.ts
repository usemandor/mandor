/** Taking a change back: bringing back what it deleted, or turning back what it edited. */
export type UndoKind = 'restore' | 'revert';

const TRAILER = /^Mandor-Undoes: (restore|revert) ([0-9a-f]+)$/mu;

/** The line of a message that says which change it took back, so it reads as that. */
export function undoTrailer(kind: UndoKind, id: string): string {
    return `Mandor-Undoes: ${kind} ${id}`;
}

/** Both groups are part of every match, and the first one is a kind. */
type Trailer = RegExpExecArray & { 1: UndoKind; 2: string };

export function undoneBy(message: string): { kind: UndoKind; id: string } | null {
    const found = TRAILER.exec(message) as Trailer | null;

    return found === null ? null : { kind: found[1], id: found[2] };
}
