import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { caFiles } from '../../../src/run/ca-files.js';

const CERT = fileURLToPath(new URL('../support/tls/cert.pem', import.meta.url));

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-cli-ca-'));
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('the authority files of --cacert', () => {
    it('are read before the run and handed on by their whole path', async () => {
        await expect(caFiles([CERT])).resolves.toEqual([CERT]);
        await expect(caFiles([])).resolves.toEqual([]);
    });

    it('stop the command, written wrong, at a file that cannot be read', async () => {
        const missing = join(dir, 'missing.pem');

        await expect(caFiles([CERT, missing])).rejects.toThrow(
            new UsageError(`--cacert cannot read "${missing}".`),
        );
    });

    it('stop the command at a file that holds no PEM certificate', async () => {
        const key = join(dir, 'ca.der');

        await writeFile(key, 'not a certificate');

        await expect(caFiles([key])).rejects.toThrow(
            new UsageError(`--cacert takes PEM files, and "${key}" holds no certificate.`),
        );
        await expect(caFiles([key])).rejects.toBeInstanceOf(UsageError);
    });
});
