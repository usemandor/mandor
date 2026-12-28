import type { SendBody, StreamedBody } from '@mandor/transport-sync';

/** Whether these bytes hold `wanted`, across the pieces they are read in too. */
export async function spells(body: SendBody, wanted: Buffer): Promise<boolean> {
    if (body instanceof Uint8Array) {
        return Buffer.from(body).includes(wanted);
    }

    let tail = Buffer.alloc(0);

    for await (const piece of body.chunks()) {
        const read = Buffer.concat([tail, piece]);

        if (read.includes(wanted)) {
            return true;
        }

        tail = read.subarray(Math.max(0, read.length - wanted.length + 1));
    }

    return false;
}

/** The whole of a streamed body, held: only for one known to be small. */
export async function wholeOf(body: StreamedBody): Promise<Buffer> {
    const pieces: Uint8Array[] = [];

    for await (const piece of body.chunks()) {
        pieces.push(piece);
    }

    return Buffer.concat(pieces);
}

function isHeld(piece: SendBody): piece is Uint8Array {
    return piece instanceof Uint8Array;
}

async function* chunksOf(pieces: readonly SendBody[]): AsyncGenerator<Uint8Array> {
    for (const piece of pieces) {
        if (isHeld(piece)) {
            yield piece;
        } else {
            yield* piece.chunks();
        }
    }
}

/**
 * Pieces as one body. All held, their bytes; with one that is streamed, a streamed one, whose
 * outline is the pieces that are held.
 */
export function joinedBody(pieces: readonly SendBody[]): SendBody {
    const held = pieces.filter(isHeld);

    if (held.length === pieces.length) {
        return new Uint8Array(Buffer.concat(held));
    }

    const joined: StreamedBody = {
        byteLength: pieces.reduce((bytes, piece) => bytes + piece.byteLength, 0),
        chunks: () => chunksOf(pieces),
        outline: new Uint8Array(Buffer.concat(held)),
    };

    return joined;
}
