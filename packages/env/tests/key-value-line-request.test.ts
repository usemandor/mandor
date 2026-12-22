import type { RequestLine } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { linesOfBulk, type BulkMemory } from '../src/components/key-value/key-value-bulk-rows.js';
import type { KeyValueLine } from '../src/components/key-value/key-value-line.js';
import { keyValueLinesOf, requestLinesOf } from '../src/components/key-value/key-value-request.js';

function line(
    id: string,
    name: string,
    value = '',
    extra: Partial<KeyValueLine> = {},
): KeyValueLine {
    return {
        disabled: false,
        id,
        name,
        value,
        ...extra,
    };
}

function requestLine(key: string, value: string, extra: Partial<RequestLine> = {}): RequestLine {
    return {
        enabled: true,
        key,
        value,
        ...extra,
    };
}

describe('the table and the request lines it is a view of', () => {
    it('draws the request lines as the table reads them', () => {
        const lines = keyValueLinesOf([
            requestLine('room', '1'),
            requestLine('draft', 'x', {
                description: 'sin uso',
                enabled: false,
                meta: { type: 'integer' },
            }),
        ]);

        expect(lines).toEqual([
            { disabled: false, id: '0', name: 'room', value: '1' },
            {
                description: 'sin uso',
                disabled: true,
                id: '1',
                meta: { type: 'integer' },
                name: 'draft',
                value: 'x',
            },
        ]);
    });

    it('writes the table back, with what the document gave the line travelling by identity', () => {
        const previous = [
            requestLine('room', '1', { required: true, schema: '{"type":"string"}' }),
            requestLine('page', '2'),
        ];
        const written = requestLinesOf(
            [
                line('0', 'room', '1', { description: 'la sala' }),
                line('1', 'page', '3'),
                line('4', 'token', 'abc', { meta: { required: true, type: 'string' } }),
            ],
            previous,
        );

        expect(written).toEqual([
            {
                description: 'la sala',
                enabled: true,
                key: 'room',
                required: true,
                schema: '{"type":"string"}',
                value: '1',
            },
            { enabled: true, key: 'page', value: '3' },
            { enabled: true, key: 'token', meta: { required: true, type: 'string' }, value: 'abc' },
        ]);
    });

    it('brings a switched-off line back as off, and drops nothing the table held', () => {
        const written = requestLinesOf(
            [line('0', 'draft', 'x', { description: 'vive apagada', disabled: true })],
            [requestLine('draft', 'x', { description: 'vive apagada' })],
        );

        expect(written).toEqual([
            { description: 'vive apagada', enabled: false, key: 'draft', value: 'x' },
        ]);
    });

    it('a line drawn by a plain list keeps the words and the type the list does not draw', () => {
        const before = [
            requestLine('page', '1', {
                description: 'The page to read',
                meta: { type: 'integer' },
            }),
        ];

        expect(requestLinesOf([line('0', 'page', '2')], before)).toEqual([
            requestLine('page', '2', {
                description: 'The page to read',
                meta: { type: 'integer' },
            }),
        ]);
    });

    /** The table draws the type it was given; a type cleared there is gone, not kept from before. */
    it('a line whose type the table cleared leaves without it', () => {
        const before = [requestLine('page', '1', { meta: { required: true, type: 'integer' } })];
        const [drawn] = keyValueLinesOf(before);

        if (drawn === undefined) {
            throw new Error('no line drawn');
        }

        expect(requestLinesOf([{ ...drawn, meta: undefined }], before)).toEqual([
            requestLine('page', '1'),
        ]);
    });

    it('a round trip gives back the lines it took, in the order they were written', () => {
        const lines = [
            requestLine('dryRun', 'true', { enabled: false }),
            requestLine('Content-Type', 'application/json'),
        ];

        expect(requestLinesOf(keyValueLinesOf(lines), lines)).toEqual(lines);
    });

    it('a line that says no description keeps the one the document gave it', () => {
        const written = requestLinesOf(
            [line('0', 'draft', 'x', { disabled: true })],
            [requestLine('draft', 'x', { description: 'vive apagada' })],
        );

        expect(written).toEqual([
            { description: 'vive apagada', enabled: false, key: 'draft', value: 'x' },
        ]);
    });

    it('draws what the document said of a line on the line, so the line carries it wherever it goes', () => {
        const lines = keyValueLinesOf([
            requestLine('room', '1', { required: true, schema: '{"type":"string"}' }),
            requestLine('page', '2'),
        ]);

        expect(lines).toEqual([
            {
                disabled: false,
                id: '0',
                name: 'room',
                required: true,
                schema: '{"type":"string"}',
                value: '1',
            },
            { disabled: false, id: '1', name: 'page', value: '2' },
        ]);
    });

    it('writes a line with the contract it carries when no row of the owner has its identity', () => {
        const written = requestLinesOf(
            [line('7', 'room', '1', { required: false, schema: '{"type":"string"}' })],
            [requestLine('page', '2')],
        );

        expect(written).toEqual([
            {
                enabled: true,
                key: 'room',
                required: false,
                schema: '{"type":"string"}',
                value: '1',
            },
        ]);
    });
});

/** The owner of the table the way the apps are: it draws lines by position and writes by it. */
function ownerOf(request: RequestLine[]) {
    const owner: { memory: BulkMemory; request: RequestLine[] } = { memory: { gone: [] }, request };

    return {
        owner,
        write: (text: string): void => {
            const written = linesOfBulk(text, keyValueLinesOf(owner.request), owner.memory);

            owner.memory = written.memory;
            owner.request = requestLinesOf(written.lines, owner.request);
        },
    };
}

describe('a row of the bulk text that is renamed', () => {
    it('loses, in the request too, the contract the document gave its old name', () => {
        const { owner, write } = ownerOf([
            requestLine('end', '2', {
                description: 'Fin del rango',
                required: true,
                schema: '{"type":"integer"}',
            }),
        ]);

        write('until:2');

        expect(owner.request).toEqual([
            requestLine('until', '2', { description: 'Fin del rango' }),
        ]);
        expect(owner.request[0]).not.toHaveProperty('schema');
    });
});

describe('a row of the bulk text that is deleted and written again', () => {
    const typed = requestLine('end', '2', { required: true, schema: '{"type":"integer"}' });

    it('comes back with the contract the document gave it, when it was the last one', () => {
        const { owner, write } = ownerOf([requestLine('start', '1'), typed]);

        write('start:1');

        expect(owner.request).toEqual([requestLine('start', '1')]);

        write('start:1\nend:2');

        expect(owner.request).toEqual([requestLine('start', '1'), typed]);
    });

    it('comes back with the contract the document gave it, when it was the first one', () => {
        const { owner, write } = ownerOf([typed, requestLine('start', '1')]);

        write('start:1');

        expect(owner.request).toEqual([requestLine('start', '1')]);

        write('start:1\nend:2');

        expect(owner.request).toEqual([requestLine('start', '1'), typed]);
    });

    it('comes back switched off and with its words, contract and all, when the text says it so', () => {
        const worded = requestLine('end', '2', {
            description: 'Fin del rango',
            enabled: false,
            required: true,
            schema: '{"type":"integer"}',
        });
        const { owner, write } = ownerOf([requestLine('start', '1'), worded]);

        write('start:1');
        write('start:1\n//end:2');

        expect(owner.request).toEqual([requestLine('start', '1'), worded]);
    });
});

describe('a row of the bulk text written letter by letter', () => {
    const page = requestLine('page', '1', {
        description: 'Página',
        meta: { type: 'integer' },
        required: true,
        schema: '{"type":"integer"}',
    });
    const last = requestLine('z', '9');

    it('is, in the request too, the row it was when it is taken away and pasted back', () => {
        const plain = requestLine('page', '1', { description: 'Página' });
        const { owner, write } = ownerOf([plain, last]);

        ['page:\nz:9', 'pag\nz:9', 'p\nz:9', '\nz:9', 'z:9', 'page:1\nz:9'].forEach(write);

        expect(owner.request).toEqual([plain, last]);
    });

    it('takes nothing from a deleted row because its name passes through the one of it', () => {
        const { owner, write } = ownerOf([page, last]);

        ['z:9', 'z:9\np', 'z:9\npage', 'z:9\npage_', 'z:9\npage_size:10'].forEach(write);

        expect(owner.request).toEqual([last, requestLine('page_size', '10')]);
    });

    it('starts anew when the table changed what the row says of itself in between', () => {
        const { owner, write } = ownerOf([page, last]);

        write('pag:1\nz:9');
        owner.request = owner.request.map((row) =>
            row.key === 'pag' ? { ...row, description: 'Otra' } : row,
        );
        write('pages:1\nz:9');

        expect(owner.request).toEqual([
            requestLine('pages', '1', { description: 'Otra', meta: { type: 'integer' } }),
            last,
        ]);
    });
});
