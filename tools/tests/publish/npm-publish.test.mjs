import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
    distTagOf,
    integrityIn,
    integrityOf,
    publishArgs,
    publishedPackage,
    publishNeeded,
    tarballOf,
} from '../../publish/npm-publish.mjs';

const made = [];

afterEach(() => {
    for (const dir of made.splice(0)) {
        rmSync(dir, { recursive: true, maxRetries: 10, force: true });
    }
});

/** A registry that answers one document, or a status with nothing, and notes what it was asked. */
function registry({ status = 200, document = {} }) {
    const asked = [];

    async function answer(url) {
        asked.push(url);

        return {
            status,
            ok: status >= 200 && status < 300,
            json: async () => document,
        };
    }

    return { asked, answer };
}

describe('the bytes of a tarball', () => {
    it('are named as npm names them: the sha512 of the file, in base64', () => {
        const bytes = Buffer.from('a tarball');
        const sha = createHash('sha512').update(bytes).digest('base64');

        expect(integrityOf(bytes)).toBe(`sha512-${sha}`);
    });
});

describe('what npm holds of a package', () => {
    it('is its document, read from the registry', async () => {
        const held = { versions: { '0.1.0': { dist: { integrity: 'sha512-abc' } } } };
        const { asked, answer } = registry({ document: held });

        await expect(publishedPackage('@usemandor/cli', answer)).resolves.toEqual(held);
        expect(asked).toEqual(['https://registry.npmjs.org/@usemandor%2fcli']);
    });

    /** Before its first version, a package is a 404: that is no failure, only nothing yet. */
    it('is no version for a package npm does not have yet', async () => {
        const { answer } = registry({ status: 404 });

        await expect(publishedPackage('@usemandor/cli', answer)).resolves.toEqual({ versions: {} });
    });

    it('fails when npm answers with anything else, rather than publishing blind', async () => {
        const { answer } = registry({ status: 503 });

        await expect(publishedPackage('@usemandor/cli', answer)).rejects.toThrow(/503/u);
    });

    it('gives the integrity of a version it has, and nothing for one it has not', () => {
        const held = { versions: { '0.1.0': { dist: { integrity: 'sha512-abc' } } } };

        expect(integrityIn(held, '0.1.0')).toBe('sha512-abc');
        expect(integrityIn(held, '0.2.0')).toBe('');
    });
});

describe('the tag of npm a release goes to', () => {
    const betas = { versions: { '0.0.0-stage': {}, '0.1.0-beta.1': {} } };
    const stable = { versions: { '0.1.0-beta.1': {}, '0.1.0': {} } };

    /**
     * Every command we teach is `npx @usemandor/cli`, which takes `latest`. With only betas out, a
     * beta sent to `next` would leave that command on the first one for good.
     */
    it('is latest for a beta while npm holds no stable: it is the newest there is', () => {
        expect(distTagOf('true', betas)).toBe('latest');
        expect(distTagOf('true', { versions: {} })).toBe('latest');
    });

    it('is next for a beta once there is a stable, which keeps latest', () => {
        expect(distTagOf('true', stable)).toBe('next');
    });

    it('is latest for a stable, the first one included', () => {
        expect(distTagOf('false', betas)).toBe('latest');
        expect(distTagOf('false', stable)).toBe('latest');
    });

    it('refuses a channel it cannot read', () => {
        expect(() => distTagOf('yes', betas)).toThrow(/true or false/u);
    });
});

describe('whether a release publishes', () => {
    const release = { name: '@usemandor/cli', version: '0.1.0', ours: 'sha512-ours' };

    it('does for a version npm does not have', () => {
        expect(publishNeeded({ ...release, published: '' })).toBe(true);
    });

    /**
     * The first version goes out by hand, since npm trusts a publisher only for a package that
     * exists; a run that failed once npm took it is run again. Either way the bytes are these.
     */
    it('does not for a version npm already holds with these very bytes', () => {
        expect(publishNeeded({ ...release, published: 'sha512-ours' })).toBe(false);
    });

    it('fails for a version npm holds with other bytes: npm takes a version once', () => {
        expect(() => publishNeeded({ ...release, published: 'sha512-other' })).toThrow(
            /@usemandor\/cli@0\.1\.0 is on npm with other bytes/u,
        );
    });
});

describe('the publish', () => {
    it('sends the tarball under its tag, public, running no script of the package', () => {
        expect(publishArgs('pkg/usemandor-cli-0.1.0-beta.1.tgz', 'latest')).toEqual([
            'publish',
            resolve('pkg/usemandor-cli-0.1.0-beta.1.tgz'),
            '--tag',
            'latest',
            '--access',
            'public',
            '--ignore-scripts',
        ]);
    });
});

describe('the tarball of a release', () => {
    it('is the one npm pack names for the package and the version of the plan', () => {
        const dir = mkdtempSync(join(tmpdir(), 'mandor-npm-publish-'));

        made.push(dir);
        writeFileSync(join(dir, 'usemandor-cli-0.1.0-beta.1.tgz'), 'bytes');

        expect(tarballOf(dir, '@usemandor/cli', '0.1.0-beta.1')).toBe(
            join(dir, 'usemandor-cli-0.1.0-beta.1.tgz'),
        );
    });

    it('fails when the draft holds no tarball of that version', () => {
        const dir = mkdtempSync(join(tmpdir(), 'mandor-npm-publish-'));

        made.push(dir);
        writeFileSync(join(dir, 'usemandor-cli-0.1.0-beta.1.tgz'), 'bytes');

        expect(() => tarballOf(dir, '@usemandor/cli', '0.1.0-beta.2')).toThrow(
            /usemandor-cli-0\.1\.0-beta\.2\.tgz/u,
        );
    });
});
