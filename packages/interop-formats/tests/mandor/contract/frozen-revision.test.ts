import { createHash } from 'node:crypto';
import {
    appendFileSync,
    cpSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    symlinkSync,
    unlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { PUBLISHED_CONTRACT_REVISIONS, WORKSPACE_CONTRACT_REVISION } from '@mandor/schema';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { contractFolder, contractRevisions } from '../support/contract-file.js';

import { revisionSums, SUMS_FILE } from './support/revision-sums.js';

/** What a person reads when a file of a published revision is not the one that went out. */
const FROZEN =
    'A published revision never changes. Raise WORKSPACE_CONTRACT_REVISION and publish a new one.';

/**
 * The sha256 of the list of sums of each published revision, as it went out. The list lives in
 * the folder it vouches for, so a file changed together with its line in the list would still
 * match it; this digest does not move with them. The only digests ever replaced are the ones of
 * the day the revisions were re-issued at usemandor.com: their `$id` and the line that says so in
 * their `CHANGELOG.md` are the whole difference.
 */
const PUBLISHED_SUMS_DIGEST = new Map([
    ['1.0.0', '57f4ced358d17e0a77efab37372616d7df4bd390630afaf8002e6746ea0dbb58'],
    ['1.1.0', '2b273d605a80e3c31de4c1149d98c66501e639f74be73b1bd75c9ce235c70db2'],
    ['1.1.1', '9da7904ba8e1b5f7e80d95a3654f7c9fbbf3b17e43b3f5b75ebcd7591b423198'],
    ['1.2.0', '8d7f72cebbff2d5439670c135626dc3f1ade130fc57d2a849242b532ed94a87c'],
    ['1.3.0', 'd3c0a71365f01aea22e7e8a3b892763ef70b9217cb23bd82b2748289c3eaa6ac'],
    ['1.4.0', 'd7428f579767099ff86496831f36609d99f711d55d19f1e529ee434b0062b009'],
]);

const byNumber = new Intl.Collator('en', { numeric: true }).compare;

const SchemaHead = z.object({ $id: z.string() });

function textOf(revision: string, file: string): string {
    return readFileSync(join(contractFolder(revision), file), 'utf8');
}

describe.each(PUBLISHED_CONTRACT_REVISIONS)(
    'the published revision %s of the contract',
    (revision) => {
        it('holds the files it went out with, and no byte of them has changed', () => {
            expect(revisionSums(contractFolder(revision)), FROZEN).toBe(
                textOf(revision, SUMS_FILE),
            );
        });

        it('keeps the list of sums it went out with, which no edit of the folder moves', () => {
            const digest = createHash('sha256')
                .update(readFileSync(join(contractFolder(revision), SUMS_FILE)))
                .digest('hex');

            expect(digest, FROZEN).toBe(PUBLISHED_SUMS_DIGEST.get(revision));
        });

        it('calls its schema by the address of its own revision on usemandor.com', () => {
            const { $id } = SchemaHead.parse(JSON.parse(textOf(revision, 'workspace.schema.json')));

            expect($id).toBe(
                `https://usemandor.com/schemas/workspace/${revision}/workspace.schema.json`,
            );
        });

        it('carries the licence it is published under: Apache-2.0', () => {
            const licence = textOf(revision, 'LICENSE');

            expect(licence).toContain('Apache License');
            expect(licence).toContain('Version 2.0, January 2004');
        });

        it('opens its changelog by saying which revision it is', () => {
            expect(textOf(revision, 'CHANGELOG.md').startsWith(`# ${revision} `)).toBe(true);
        });
    },
);

describe('the revisions of the contract', () => {
    it('are written by the build at or after the last one that is published', () => {
        const newest = [...PUBLISHED_CONTRACT_REVISIONS, WORKSPACE_CONTRACT_REVISION]
            .toSorted(byNumber)
            .at(-1);

        expect(newest).toBe(WORKSPACE_CONTRACT_REVISION);
    });

    it('have a folder only when they are published or are the one being written', () => {
        const known = new Set([...PUBLISHED_CONTRACT_REVISIONS, WORKSPACE_CONTRACT_REVISION]);

        expect(contractRevisions().filter((revision) => !known.has(revision))).toEqual([]);
    });

    it('pin each one that is published by the digest of its list of sums, and no other', () => {
        expect([...PUBLISHED_SUMS_DIGEST.keys()]).toEqual([...PUBLISHED_CONTRACT_REVISIONS]);
    });

    it('have a folder each, for every one that is published', () => {
        expect(contractRevisions()).toEqual(
            expect.arrayContaining([...PUBLISHED_CONTRACT_REVISIONS]),
        );
    });
});

describe('the sums of a revision', () => {
    const made: string[] = [];

    function original(): string {
        return revisionSums(contractFolder(WORKSPACE_CONTRACT_REVISION));
    }

    /** A folder of its own, taken away after the test: Windows holds a file a while. */
    function tempFolder(): string {
        const folder = mkdtempSync(join(tmpdir(), 'mandor-revision-'));

        made.push(folder);

        return folder;
    }

    function copyOfRevision(): string {
        const folder = tempFolder();

        cpSync(contractFolder(WORKSPACE_CONTRACT_REVISION), folder, { recursive: true });

        return folder;
    }

    afterEach(() => {
        for (const folder of made.splice(0)) {
            rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
        }
    });

    it('are the line sha256sum writes: the sum, two spaces and the path from the folder', () => {
        const folder = tempFolder();

        mkdirSync(join(folder, 'inside'));
        writeFileSync(join(folder, 'inside', 'a.txt'), 'abc');

        expect(revisionSums(folder)).toBe(
            'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  inside/a.txt\n',
        );
    });

    it('list every file once, in the order of their paths', () => {
        const paths = original()
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => line.slice('0'.repeat(64).length + 2));

        expect(paths).toEqual(paths.toSorted());
        expect(new Set(paths).size).toBe(paths.length);
        expect(paths).toEqual(
            expect.arrayContaining(['workspace.schema.json', 'conformance/cases.json']),
        );
    });

    it('are the same wherever the folder of the revision sits', () => {
        expect(revisionSums(copyOfRevision())).toBe(original());
    });

    it('leave out their own list, so writing it changes nothing', () => {
        const folder = copyOfRevision();

        writeFileSync(join(folder, SUMS_FILE), 'any text');

        expect(revisionSums(folder)).toBe(original());
    });

    it('change with one byte of a file', () => {
        const folder = copyOfRevision();

        appendFileSync(join(folder, 'workspace.schema.json'), ' ');

        expect(revisionSums(folder)).not.toBe(original());
    });

    it('change when a file is added', () => {
        const folder = copyOfRevision();

        writeFileSync(join(folder, 'extra.json'), '{}');

        expect(revisionSums(folder)).not.toBe(original());
    });

    it('refuse an entry that is neither a file nor a folder, such as a link', () => {
        const folder = copyOfRevision();

        symlinkSync(join(folder, 'examples'), join(folder, 'linked'), 'junction');

        expect(() => revisionSums(folder)).toThrow(
            'A revision holds only files and folders: linked is neither',
        );
    });

    it('change when a file is taken away', () => {
        const folder = copyOfRevision();

        unlinkSync(join(folder, 'examples', 'request.mandor.yaml'));

        expect(revisionSums(folder)).not.toBe(original());
    });
});
