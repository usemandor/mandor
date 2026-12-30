import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ResponseBody } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { draftBodyOf } from '../../../../src/main/history/draft-body.js';

const LEFT_OUT = { body: { type: 'binary', file: '' }, files: [''] };

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-draft-body-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function draftOf(body: ResponseBody | null, type: string) {
    const headers: [string, string][] = [['Content-Type', type]];
    const request = { method: 'POST', url: 'http://api.test/', headers, body };

    return draftBodyOf(root, request, (text) => text);
}

function inline(text: string): ResponseBody {
    return { kind: 'inline', encoding: 'utf8', text };
}

describe('the body of a remembered request', () => {
    it.each([
        ['application/problem+json', 'json'],
        ['text/xml; charset=utf-8', 'xml'],
        ['application/javascript', 'text'],
    ])('comes back of %s as %s', async (type, kind) => {
        expect(await draftOf(inline('x'), type)).toEqual({
            body: { type: kind, content: 'x' },
            files: [],
        });
    });

    it('is none when nothing was sent', async () => {
        expect(await draftOf(null, 'text/plain')).toEqual({ body: { type: 'none' }, files: [] });
    });

    it('does not travel of a type that is no text', async () => {
        expect(await draftOf(inline('x'), 'image/png')).toEqual(LEFT_OUT);
    });

    it('does not travel when its file is gone or too big to edit', async () => {
        const stored = { kind: 'stored', ref: 'a'.repeat(64), contentType: 'text/plain' } as const;

        expect(await draftOf({ ...stored, bytes: 10 }, 'text/plain')).toEqual(LEFT_OUT);
        expect(await draftOf({ ...stored, bytes: 20_000_000 }, 'text/plain')).toEqual(LEFT_OUT);
    });
});
