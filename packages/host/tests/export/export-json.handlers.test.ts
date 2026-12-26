import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { InteropFormat } from '@mandor/interop-core';
import { afterEach, describe, expect, it } from 'vitest';

import { fixtureFormat } from '../interop/fixture-format.js';
import { idsOf, openBench, writeOf, type ExportBench } from './export-bench.js';

let bench: ExportBench;

const eitherWay: InteropFormat = {
    ...fixtureFormat,
    load: async () => ({
        ...(await fixtureFormat.load()),
        textOf: () => 'as: yaml\n',
        jsonOf: () => '{ "as": "json" }\n',
    }),
};

async function textWrittenAt(name: string): Promise<string> {
    bench = await openBench([eitherWay]);
    bench.chosen = join(bench.dir, name);
    await writeOf(bench, await idsOf(bench, 'connection'));

    return readFile(bench.chosen, 'utf8');
}

afterEach(async () => {
    await bench.stop();
});

describe('the text of an export, by the name the person gave the file', () => {
    it('is JSON in a .json file, when the format can be either', async () => {
        await expect(textWrittenAt('api.JSON')).resolves.toBe('{ "as": "json" }\n');
    });

    it('is what the format writes under any other name', async () => {
        await expect(textWrittenAt('api.yaml')).resolves.toBe('as: yaml\n');
    });
});
