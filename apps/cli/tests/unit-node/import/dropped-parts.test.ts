import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { testIo } from '../support/test-io.js';

/** One of each thing a workspace has no place for, in one contract. */
const SPEC = `openapi: 3.1.0
info: { title: Orders, version: 1.0.0 }
components:
  securitySchemes:
    bearer: { type: http, scheme: bearer }
    key: { type: apiKey, in: header, name: X-Key }
paths:
  /orders:
    post:
      summary: create
      security: [{ bearer: [] }, { key: [] }]
      requestBody:
        content:
          application/json: { schema: { type: object } }
          multipart/form-data: { schema: { type: object } }
      responses:
        '201':
          description: ok
          headers:
            X-Total: { schema: { type: integer } }
webhooks:
  paid:
    post:
      responses: { '200': { description: ok } }
`;

let fixture: CliFixture;
let spec: string;

async function run(...argv: string[]): Promise<string> {
    const { io, out, err } = testIo(argv, { appData: fixture.appData });

    expect(await runMandor(io), err.text()).toBe(0);

    return out.text();
}

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();

    spec = join(dirname(fixture.root), 'orders.yaml');
    await writeFile(spec, SPEC);
});

afterEach(async () => {
    await fixture.stop();
});

describe('what an import of a contract leaves out', () => {
    it('does not enter the webhooks, says so, and an export has none', async () => {
        const report = await run('import', spec, '--new-workspace', '--json');
        const file = join(dirname(fixture.root), 'out.json');

        expect(report).toContain('"sectionDropped"');
        await run('export', 'Orders', '--format', 'openapi', '--out', file);
        expect(JSON.parse(await readFile(file, 'utf8'))).not.toHaveProperty('webhooks');
    });

    it('names the operation and what of it', async () => {
        const said = await run('import', spec, '--new-workspace');

        expect(said).toContain('section dropped (key: webhooks)');
        expect(said).toContain('body types dropped (count: 1): create: multipart/form-data');
        expect(said).toContain('securities dropped (count: 1): create: key');
        expect(said).toContain('response header details dropped (count: 1): create: X-Total (201)');
    });
});
