import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { holdsVariables, redacted, secretSafeSides } from '../../src/undo/secret-safe.js';
import { blobOf, environment, origins, QA, saved, WS } from '../support/origin.js';

const origin = origins();

const DOC = `${WS}/docs/secrets.md`;

describe('a text fit to leave the history', () => {
    it('is always rewritten without secrets for the files that hold variables', () => {
        expect(holdsVariables(QA)).toBe(true);
        expect(holdsVariables('globals.yaml')).toBe(true);
        expect(holdsVariables(DOC)).toBe(false);
        expect(holdsVariables(`${WS}/environments/qa.yaml.bak`)).toBe(false);
    });

    it('leaves a doc that only talks about the mark, and takes the value out of a copy', () => {
        const doc = 'Mark it:\n\nsecret: true\n';

        expect(redacted(DOC, doc, new Set(), true)).toBe(doc);
        expect(redacted(`${QA}.bak`, environment('s3cr3t', true), new Set(['token']), false)).toBe(
            environment('""', true),
        );
    });

    it('is null while a value of a secret stays in it, whatever the bytes between', () => {
        const spaced = environment('s3cr3t', true).replaceAll('', '\0');

        expect(redacted(`${QA}.bak`, spaced, new Set(), false)).toBeNull();
    });
});

describe('the two sides of a file of a change', () => {
    it('empties both for a name that is secret only today, marking the one that goes back', async () => {
        const { root } = await origin();

        await saved(root, { [QA]: environment('one', false) });

        const before = await blobOf(root, QA);

        await saved(root, { [QA]: environment('two', false) });

        const after = await blobOf(root, QA);

        await saved(root, { [QA]: environment('""', true) });

        const file = { path: QA, status: 'modified' as const, before, after };

        expect(await secretSafeSides(root, file, true)).toEqual({
            before: environment('""', true),
            after: environment('""', false),
        });
        expect(await secretSafeSides(root, file, false)).toEqual({
            before: environment('""', false),
            after: environment('""', false),
        });
    });

    it('is read with a folder standing today where the file was', async () => {
        const { root } = await origin();
        const before = await blobOf(root, QA);
        const file = { path: QA, status: 'deleted' as const, before, after: null };

        await rm(join(root, QA));
        await mkdir(join(root, QA));

        expect((await secretSafeSides(root, file, false))?.before).toContain('name: QA');
    });

    it('is empty on the side the change had not', async () => {
        const { root } = await origin();
        const before = await blobOf(root, QA);
        const file = { path: QA, status: 'deleted' as const, before, after: null };

        expect((await secretSafeSides(root, file, false))?.after).toBe('');
    });
});
