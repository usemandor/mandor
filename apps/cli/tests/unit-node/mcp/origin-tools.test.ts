import { execFileSync } from 'node:child_process';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { listOrigins } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const ADDED = z.object({ app: z.string(), name: z.string(), kind: z.string(), url: z.string() });

const LISTED = z.object({
    origins: z.array(z.object({ app: z.string(), name: z.string(), folder: z.string() })),
});

const WORKSPACES = z.object({ workspaces: z.array(z.object({ origin: z.string() })) });

let fixture: CliFixture;
let session: McpSession;
let base: string;

function git(cwd: string, ...args: string[]): void {
    execFileSync('git', args, { cwd, stdio: 'pipe' });
}

/** A bare repository of this machine, standing in for the server of an origin. */
async function bare(name: string): Promise<string> {
    const path = join(base, `${name}.git`);

    await mkdir(path, { recursive: true });
    git(path, 'init', '--bare', '-b', 'main');

    return path;
}

async function publish(path: string, file: string, text: string): Promise<void> {
    const source = `${path}-source`;

    git(base, 'clone', '--', path, source);
    await writeFile(join(source, file), text);
    git(source, 'add', '.');
    git(source, '-c', 'user.name=Other', '-c', 'user.email=o@example.test', 'commit', '-m', 'one');
    git(source, 'push', 'origin', 'HEAD:main');
}

/** What the folder of the origins of Request holds: the copies it has, and no half one. */
function folders(): Promise<string[]> {
    return readdir(dirname(fixture.root));
}

function requestOrigins(): ReturnType<typeof listOrigins> {
    return listOrigins(join(fixture.appData, '@mandor', 'sync'));
}

beforeEach(async () => {
    fixture = await startCliFixture();
    base = join(dirname(fixture.appData), 'servers');
    await mkdir(base, { recursive: true });
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

describe('adding an origin for an agent', () => {
    it('starts an empty repository, beside the local one, and lists it', async () => {
        const url = await bare('empty');
        const added = await session.json(
            'add_origin',
            { app: 'request', name: 'Team', url },
            ADDED,
        );
        const [local, team] = await requestOrigins();

        expect(added).toMatchObject({ app: 'request', name: 'Team', kind: 'remote' });
        expect(local?.id).toBe('local');
        expect(team?.root).toBe(join(dirname(fixture.root), team?.id ?? ''));
        expect(await readdir(team?.root ?? '')).toContain('mandor.yaml');

        const listed = await session.json('list_origins', { app: 'request' }, LISTED);

        expect(listed.origins.map(({ name }) => name)).toEqual(['Local', 'Team']);
        // Where `mandor validate` reads each one.
        expect(listed.origins.map(({ folder }) => folder)).toEqual([local?.root, team?.root]);
    });

    it('brings the workspaces of one that holds them', async () => {
        const url = await bare('full');

        await publish(url, 'mandor.yaml', 'version: 1\nname: Full\n');
        await session.json('add_origin', { app: 'request', name: 'Full', url }, ADDED);

        const origins = (await requestOrigins()).map(({ name }) => name);

        expect(origins).toEqual(['Local', 'Full']);
        await session.json('list_workspaces', {}, WORKSPACES);
    });

    it('leaves neither a folder nor a row when the repository is somebody else’s', async () => {
        const url = await bare('foreign');
        const before = await folders();

        await publish(url, 'README.md', 'not ours\n');

        const refused = await session.refusal('add_origin', { app: 'request', name: 'X', url });

        expect(refused).toContain('does not belong to Mandor');
        expect(await folders()).toEqual(before);
        expect(await requestOrigins()).toHaveLength(1);
    });

    it('leaves nothing when git cannot reach the address', async () => {
        const before = await folders();
        const url = join(base, 'not-a-repository');

        await mkdir(url, { recursive: true });

        const refused = await session.refusal('add_origin', { app: 'request', name: 'X', url });

        expect(refused).toContain('nothing was added');
        expect(await folders()).toEqual(before);
        expect(await requestOrigins()).toHaveLength(1);
    });

    it('takes one of two calls that ask for the same repository at once', async () => {
        const url = await bare('twice');
        const answers = await Promise.all(
            ['One', 'Two'].map((name) => session.call('add_origin', { app: 'request', name, url })),
        );

        expect(answers.filter(({ isError }) => isError)).toHaveLength(1);
        expect(answers.map(({ text }) => text).join(' ')).toContain('already the origin');
        expect(await requestOrigins()).toHaveLength(2);
    });

    it('refuses a name the app already has', async () => {
        const url = await bare('named');
        const refused = await session.refusal('add_origin', {
            app: 'request',
            name: 'Local',
            url,
        });

        expect(refused).toContain('already named "Local"');
    });

    it('asks for the app to be opened once when it never was', async () => {
        const url = await bare('unopened');
        const other = await startMcpSession(join(base, 'no-app-data'));
        const refused = await other.refusal('add_origin', { app: 'request', name: 'X', url });
        const listed = await other.refusal('list_origins', {});

        await other.close();

        expect(refused).toContain('open Mandor once');
        expect(listed).toContain('open Mandor once');
    });

    it.each([
        [{ repos: ['unused'] }, 'the folders it was started with'],
        [{ origin: 'Local' }, 'a single origin'],
    ])('adds nothing when the server serves only part of the machine (%#)', async (ask, why) => {
        const url = await bare('restricted');
        const restricted = await startMcpSession(fixture.appData, ask);
        const refused = await restricted.refusal('add_origin', { app: 'request', name: 'X', url });

        await restricted.close();

        expect(refused).toContain(why);
        expect(await requestOrigins()).toHaveLength(1);
    });
});
