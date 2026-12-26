import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { createActivityRecorder } from '../../../../src/main/record/activity-recorder.js';
import {
    registerRecordHandlers,
    type RecordHandlerDeps,
} from '../../../../src/main/record/record.handlers.js';

// The recorder opens the file it is given, so the path has to exist on every machine.
const ECHO = join(tmpdir(), 'echo.jsonl');
const OTHER = join(tmpdir(), 'other.jsonl');

type Handler = (event: unknown, raw: unknown) => Promise<unknown>;

/** What the window holds after the save dialog answered: the path main itself handed out. */
async function picked(handlers: Map<string, Handler>, name = 'echo.jsonl'): Promise<void> {
    await handlers.get('record:pick')?.({}, { suggestedName: name });
}

function harness(): { deps: RecordHandlerDeps; handlers: Map<string, Handler> } {
    const recorder = createActivityRecorder({ onState: vi.fn() });
    const deps: RecordHandlerDeps = {
        chooseSavePath: vi.fn((name: string) => Promise.resolve(join(tmpdir(), name))),
        recorder,
        reveal: vi.fn(),
    };
    const handlers = new Map<string, Handler>();
    const ipc = {
        handle: (channel: string, listener: Handler) => {
            handlers.set(channel, listener);
        },
        removeHandler: () => undefined,
    };

    registerRecordHandlers(ipc, deps);

    return { deps, handlers };
}

describe('the channels of the recording', () => {
    it('answers the pick with the path the dialog produced', async () => {
        const { deps, handlers } = harness();

        const answer = await handlers.get('record:pick')?.({}, { suggestedName: 'echo.jsonl' });

        expect(answer).toEqual({ ok: true, value: { path: ECHO } });
        expect(deps.chooseSavePath).toHaveBeenCalledWith('echo.jsonl');
    });

    /** The name of a connection is free text: a slash in it would name a folder to the dialog. */
    it.each([
        ['chat / precios: ¿v2?.jsonl', 'chat-precios-v2.jsonl'],
        ['???.jsonl', 'recording.jsonl'],
        ['CON.jsonl', 'con-2.jsonl'],
    ])('suggests %j to the dialog as a name a file can take', async (suggestedName, name) => {
        const { deps, handlers } = harness();

        await handlers.get('record:pick')?.({}, { suggestedName });

        expect(deps.chooseSavePath).toHaveBeenCalledWith(name);
    });

    it('starts with the path the user picked and refuses a second file for one connection', async () => {
        const { handlers } = harness();
        const start = handlers.get('record:start') ?? (() => Promise.resolve(undefined));

        await picked(handlers);
        await picked(handlers, 'other.jsonl');
        await start({}, { connectionId: 'echo', path: ECHO });

        const again = await start({}, { connectionId: 'echo', path: OTHER });

        expect(again).toMatchObject({ ok: false, error: { code: 'record-active' } });
    });

    it('tells a file the system would not open apart from a recording already running', async () => {
        const { deps, handlers } = harness();
        const unreachable = join(tmpdir(), 'mandor-no-such-folder', 'echo.jsonl');

        vi.mocked(deps.chooseSavePath).mockResolvedValueOnce(unreachable);
        await picked(handlers);

        const answer = await handlers.get('record:start')?.(
            {},
            { connectionId: 'echo', path: unreachable },
        );

        expect(answer).toMatchObject({ ok: false, error: { code: 'fs-write' } });
    });

    it('refuses to start without a path the user chose', async () => {
        const { handlers } = harness();

        const answer = await handlers.get('record:start')?.({}, { connectionId: 'echo' });

        expect(answer).toMatchObject({ ok: false, error: { code: 'bad-request' } });
    });

    /** The window names the path, but only main's own dialog can have produced it. */
    it('refuses to start on a path the save dialog never gave', async () => {
        const { handlers } = harness();

        await picked(handlers);

        const answer = await handlers.get('record:start')?.(
            {},
            { connectionId: 'echo', path: OTHER },
        );

        expect(answer).toMatchObject({ ok: false, error: { code: 'bad-request' } });
    });

    it('stops and answers where the file stayed, and refuses a stop without a recording', async () => {
        const { handlers } = harness();
        const start = handlers.get('record:start') ?? (() => Promise.resolve(undefined));

        await picked(handlers);
        await start({}, { connectionId: 'echo', path: ECHO });

        const stopped = await handlers.get('record:stop')?.({}, { connectionId: 'echo' });

        expect(stopped).toEqual({ ok: true, value: { entries: 0, path: ECHO } });

        const again = await handlers.get('record:stop')?.({}, { connectionId: 'echo' });

        expect(again).toMatchObject({ ok: false, error: { code: 'bad-request' } });
    });

    // skip-policy: /dev/full, the file every write to fails, exists on Linux only.
    it.skipIf(!existsSync('/dev/full'))(
        'answers a stop whose file stayed short as a write that failed, with no path',
        async () => {
            const { deps, handlers } = harness();

            vi.mocked(deps.chooseSavePath).mockResolvedValueOnce('/dev/full');
            await picked(handlers);
            await handlers.get('record:start')?.({}, { connectionId: 'echo', path: '/dev/full' });
            deps.recorder.write({
                connectionId: 'echo',
                records: [{ at: 0, data: 'hola', direction: 'in' }],
            });

            const stopped = await handlers.get('record:stop')?.({}, { connectionId: 'echo' });

            expect(stopped).toMatchObject({ ok: false, error: { code: 'fs-write' } });
        },
    );

    it('answers whether the connection is being written', async () => {
        const { handlers } = harness();
        const start = handlers.get('record:start') ?? (() => Promise.resolve(undefined));

        await picked(handlers);
        await start({}, { connectionId: 'echo', path: ECHO });

        const answer = await handlers.get('record:status')?.({}, { connectionId: 'echo' });

        expect(answer).toEqual({ ok: true, value: { active: true, entries: 0 } });
    });

    it('hands the path to the port that shows it where it lives', async () => {
        const { deps, handlers } = harness();

        await picked(handlers);
        await handlers.get('record:reveal')?.({}, { path: ECHO });

        expect(deps.reveal).toHaveBeenCalledWith(ECHO);
    });

    it('refuses to show a path the save dialog never gave', async () => {
        const { deps, handlers } = harness();

        const answer = await handlers.get('record:reveal')?.({}, { path: ECHO });

        expect(answer).toMatchObject({ ok: false, error: { code: 'bad-request' } });
        expect(deps.reveal).not.toHaveBeenCalled();
    });
});
