import { writtenNumberOf } from './written-numbers.js';

/** A piece still to write: text as it goes, or a value yet to be opened. */
type Piece = string | { readonly value: unknown };

function enclosed(open: string, close: string, members: readonly Piece[][]): Piece[] {
    const separated = members.flatMap((member, at) => (at === 0 ? member : [',', ...member]));

    return [open, ...separated, close];
}

function piecesOfList(values: readonly unknown[]): Piece[] {
    const members = values.map((value): Piece[] => [{ value: value ?? null }]);

    return enclosed('[', ']', members);
}

function piecesOfRecord(record: object): Piece[] {
    const members = Object.entries(record)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]): Piece[] => [`${JSON.stringify(key)}:`, { value }]);

    return enclosed('{', '}', members);
}

function piecesOf(value: unknown): Piece[] {
    const written = writtenNumberOf(value);

    if (written !== undefined) {
        return [written];
    }

    if (value instanceof Uint8Array) {
        return [`"[binary · ${String(value.byteLength)} bytes]"`];
    }

    if (Array.isArray(value)) {
        return piecesOfList(value);
    }

    if (typeof value === 'object' && value !== null) {
        return piecesOfRecord(value);
    }

    return [JSON.stringify(value)];
}

/**
 * A value as JSON text, however deep it nests. What a server sends has no ceiling, and
 * `JSON.stringify` overflows the stack on some of it, inside a callback nobody catches. Bytes are
 * told by their size: the text would otherwise be a list of numbers four times as long. A number
 * the server wrote in a way a double would lose goes back as it travelled.
 */
export function jsonAtAnyDepth(value: unknown): string {
    const pending: Piece[] = [{ value }];
    let text = '';

    for (let piece = pending.pop(); piece !== undefined; piece = pending.pop()) {
        if (typeof piece === 'string') {
            text += piece;

            continue;
        }

        for (const each of piecesOf(piece.value).reverse()) {
            pending.push(each);
        }
    }

    return text;
}
