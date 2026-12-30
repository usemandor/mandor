import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

import { dockerResources, engineOf } from '../../ci/docker-resources.mjs';

const GIB = 1024 ** 3;

describe('what a local CI run takes of the machine', () => {
    it.each([
        { cores: 8, memory: 7.75 * GIB, cpus: '6', cpuset: '0-5', limit: '6g' },
        { cores: 2, memory: 4 * GIB, cpus: '2', cpuset: '0-1', limit: '4g' },
        { cores: 1, memory: 8 * GIB, cpus: '1', cpuset: '0-0', limit: '6g' },
        { cores: 32, memory: 64 * GIB, cpus: '12', cpuset: '0-11', limit: '12g' },
        { cores: 16, memory: 7.75 * GIB, cpus: '6', cpuset: '0-5', limit: '6g' },
    ])(
        'leaves room on an engine of $cores cores and $memory bytes',
        ({ cores, memory, cpus, cpuset, limit }) => {
            expect(dockerResources({ cores, memory }, {})).toEqual({
                MANDOR_CI_CPUS: cpus,
                MANDOR_CI_CPUSET: cpuset,
                MANDOR_CI_MEMORY: limit,
            });
        },
    );

    it('keeps what the environment says', () => {
        const asked = {
            MANDOR_CI_CPUS: '3',
            MANDOR_CI_CPUSET: '4-6',
            MANDOR_CI_MEMORY: '5g',
        };

        expect(dockerResources({ cores: 8, memory: 16 * GIB }, asked)).toEqual(asked);
    });

    /** A quota of four cores pinned to two would run on two. */
    it('pins a run to as many cores as the quota it was asked for', () => {
        const resources = dockerResources({ cores: 8, memory: 8 * GIB }, { MANDOR_CI_CPUS: '4' });

        expect(resources.MANDOR_CI_CPUSET).toBe('0-3');
    });

    it('reads what Docker says it has, and names what it could not read', () => {
        expect(engineOf('8 8322764800\n')).toEqual({ cores: 8, memory: 8_322_764_800 });
        expect(() => engineOf('\n')).toThrow('did not say');
    });

    /** Every run of compose goes through this script, so none keeps the small defaults. */
    it('is what the runner hands compose', async () => {
        const runner = await readFile(new URL('../../ci/docker-ci.mjs', import.meta.url), 'utf8');

        expect(runner).toContain("['info', '--format', '{{.NCPU}} {{.MemTotal}}']");
        expect(runner).toContain('...dockerResources(engine, process.env)');
    });
});
