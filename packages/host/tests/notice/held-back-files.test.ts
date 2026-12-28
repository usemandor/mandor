import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { noticePushSchema } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { tellHeldBack } from '../../src/notice/held-back-files.js';
import { createNoticeOutbox } from '../../src/notice/raise-notice.js';
import { announceHeldBack } from '../../src/repo/commit-events.js';
import {
    closeRepo,
    openRepo,
    spyWindow,
    type WindowSpy,
} from '../../src/testing/handler-harness.js';

let root: string;
let window: WindowSpy;
let logged: string[];
let stop: () => void;

const logger = {
    log: (_level: string, message: string) => {
        logged.push(message);
    },
    flush: () => Promise.resolve(),
};

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-held-'));
    window = spyWindow();
    logged = [];
    openRepo(root);
    stop = tellHeldBack(createNoticeOutbox(window), logger);
});

afterEach(async () => {
    stop();
    closeRepo();
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
});

async function put(path: string, text: string): Promise<void> {
    await mkdir(join(root, path, '..'), { recursive: true });
    await writeFile(join(root, path), text, 'utf8');
}

function pushed(): unknown[] {
    return window.sent.map(([, message]) => noticePushSchema.parse(message));
}

async function told(times: number): Promise<void> {
    await vi.waitFor(() => {
        expect(window.sent).toHaveLength(times);
    });
}

describe('telling that a file stays out of the history', () => {
    it('logs its path and tells the window its name alone', async () => {
        await put('copies/prod.yaml', 'name: Prod\n');

        announceHeldBack(root, 'copies/prod.yaml', true);
        await told(1);

        expect(pushed()[0]).toMatchObject({
            code: 'files-held-back',
            tone: 'warning',
            key: 'files-held-back:local',
            params: { count: 1, names: ['Prod'] },
        });
        expect(logged).toEqual([
            'copies/prod.yaml stays out of the history: it holds the value of a secret',
        ]);
        expect(JSON.stringify(pushed())).not.toContain('copies');
    });

    it('counts a file without a name, and tells each file once', async () => {
        announceHeldBack(root, 'a.bak', true);
        await told(1);
        announceHeldBack(root, 'a.bak', true);
        announceHeldBack(root, 'b.bak', true);
        await told(2);

        expect(pushed()[0]).toMatchObject({ code: 'files-held-back-unnamed' });
        expect(pushed()[1]).toMatchObject({ params: { count: 2, names: [] } });
    });

    it('tells a file again once it could go and holds a value anew', async () => {
        announceHeldBack(root, 'a.bak', true);
        await told(1);
        announceHeldBack(root, 'a.bak', false);
        announceHeldBack(root, 'a.bak', true);
        await told(2);

        expect(pushed()[1]).toMatchObject({ params: { count: 1 } });
    });

    it('says nothing of a file let go while its name was read', async () => {
        announceHeldBack(root, 'a.bak', true);
        announceHeldBack(root, 'a.bak', false);
        announceHeldBack(root, 'b.bak', true);
        await told(1);

        expect(pushed()[0]).toMatchObject({ params: { count: 1 } });
        expect(logged).toHaveLength(1);
    });

    it('says nothing of an origin that is not the open one', async () => {
        announceHeldBack(join(root, 'elsewhere'), 'a.bak', true);
        announceHeldBack(root, 'b.bak', true);
        await told(1);

        expect(pushed()[0]).toMatchObject({ params: { count: 1 } });
    });
});
