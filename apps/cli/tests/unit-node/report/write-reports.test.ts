import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { rememberSessionSecrets } from '@mandor/runner';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { jsonReport } from '../../../src/report/json-report.js';
import { junitReport } from '../../../src/report/junit-report.js';
import { makeReportFolders, writeReports } from '../../../src/report/write-reports.js';
import { RUN } from '../support/runs.js';
import { captured } from '../support/test-io.js';

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-cli-reports-'));
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('writing the documents of a run', () => {
    it('writes each into its file, its folder made first', async () => {
        const json = join(dir, 'ci', 'out', 'mandor-results.json');
        const junit = join(dir, 'ci', 'out', 'mandor-junit.xml');
        const out = captured();

        await writeReports(
            [
                { reporter: 'json', path: json },
                { reporter: 'junit', path: junit },
            ],
            RUN,
            out,
        );

        await expect(readFile(json, 'utf8')).resolves.toBe(jsonReport(RUN));
        await expect(readFile(junit, 'utf8')).resolves.toBe(junitReport(RUN));
        expect(out.text()).toBe('');
    });

    it('makes the folders of the files ahead, and refuses a file standing where one goes', async () => {
        const folder = join(dir, 'ci', 'out');
        const taken = join(dir, 'taken');

        await writeFile(taken, 'a file, not a folder\n');
        await makeReportFolders([
            { reporter: 'json', path: join(folder, 'mandor-results.json') },
            { reporter: 'junit', path: null },
        ]);

        expect((await stat(folder)).isDirectory()).toBe(true);
        await expect(
            makeReportFolders([{ reporter: 'junit', path: join(taken, 'mandor-junit.xml') }]),
        ).rejects.toThrow(`--out cannot hold the reports: ${taken}`);
    });

    /** The program leaves once the writing answers: a document still on its way would be cut. */
    it('tells a document that failed only once every other one is whole', async () => {
        const taken = join(dir, 'taken');
        const json = join(dir, 'deep', 'er', 'mandor-results.json');

        await writeFile(taken, 'a file, not a folder\n');

        const writing = writeReports(
            [
                { reporter: 'junit', path: join(taken, 'mandor-junit.xml') },
                { reporter: 'json', path: json },
            ],
            RUN,
            captured(),
        );

        await expect(writing).rejects.toThrow();
        await expect(readFile(json, 'utf8')).resolves.toBe(jsonReport(RUN));
    });

    it('writes one with no file to stdout', async () => {
        const out = captured();

        await writeReports([{ reporter: 'junit', path: null }], RUN, out);

        expect(out.text()).toBe(junitReport(RUN));
    });

    /** The write is the last hand before an artifact others download: it hides what got past. */
    it('never writes a secret of the session into a file, whatever part spells it', async () => {
        const junit = join(dir, 'mandor-junit.xml');

        rememberSessionSecrets(['testsuites']);
        await writeReports([{ reporter: 'junit', path: junit }], RUN, captured());

        const text = await readFile(junit, 'utf8');

        expect(text).not.toContain('testsuites');
        expect(text).toContain('<[redacted]');
    });
});
