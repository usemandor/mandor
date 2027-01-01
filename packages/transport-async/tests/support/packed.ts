import {
    constants,
    createBrotliCompress,
    createDeflate,
    createGzip,
    createZstdCompress,
    type BrotliCompress,
    type Deflate,
    type Gzip,
    type ZstdCompress,
} from 'node:zlib';

type Packer = Gzip | Deflate | BrotliCompress | ZstdCompress;

/** How each coding of a server that streams is written, and what puts a piece of it on the wire. */
const PACKERS: Record<string, [() => Packer, number]> = {
    gzip: [createGzip, constants.Z_SYNC_FLUSH],
    deflate: [createDeflate, constants.Z_SYNC_FLUSH],
    br: [createBrotliCompress, constants.BROTLI_OPERATION_FLUSH],
    zstd: [createZstdCompress, constants.ZSTD_e_flush],
};

/** One piece through the packer, flushed: what travels for it as soon as it is said. */
function flushed(packer: Packer, flush: number, piece: Buffer): Promise<Buffer> {
    const out: Buffer[] = [];

    function keep(chunk: Buffer): void {
        out.push(chunk);
    }

    return new Promise((resolve) => {
        packer.on('data', keep);
        packer.write(piece);
        packer.flush(flush, () => {
            packer.off('data', keep);
            resolve(Buffer.concat(out));
        });
    });
}

/** A stream in a coding: each piece as it travels, and what closing the stream adds after them. */
export type Packed = { wire: Buffer[]; tail: Buffer };

/** What the packer writes to close its stream. */
function closing(packer: Packer): Promise<Buffer> {
    const out: Buffer[] = [];

    return new Promise((resolve) => {
        packer.on('data', (chunk: Buffer) => {
            out.push(chunk);
        });
        packer.on('end', () => {
            resolve(Buffer.concat(out));
        });
        packer.end();
    });
}

/** The pieces as one stream in that coding: a plain one is left as it is. */
export async function packed(coding: string, pieces: readonly Buffer[]): Promise<Packed> {
    const [create, flush] = PACKERS[coding] ?? [];

    if (create === undefined || flush === undefined) {
        return { wire: [...pieces], tail: Buffer.alloc(0) };
    }

    const packer = create();
    const wire: Buffer[] = [];

    for (const piece of pieces) {
        wire.push(await flushed(packer, flush, piece));
    }

    return { wire, tail: await closing(packer) };
}
