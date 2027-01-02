import { collectionStore, itemResource } from '@mandor/collections';
import { LIVE_EVENTS_KEPT, type RequestLive } from '@mandor/ipc';
import { dropOriginState } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { SendResponse } from '../../../../src/renderer/features/requests/components/response/SendResponse.js';
import {
    followLive,
    liveStore,
} from '../../../../src/renderer/features/requests/lib/live-store.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { isStoppedStream } from '../../../../src/renderer/features/requests/lib/stopped-stream.js';
import type { SendEntry } from '../../../../src/renderer/features/requests/responses.slice.js';
import { AppProviders } from '../../support/app-providers.js';
import { httpResponseWith, textBody } from '../../support/http-response.js';

const RESOURCE = itemResource('Local', 'local', 'eventos');
const SEND_ID = '6f0c2f8e-7a3b-4c52-9a38-0d3f8b8c3e11';
const SENDING: SendEntry = { sendId: SEND_ID, state: 'sending' };
const EVENTS: [string, string][] = [['content-type', 'text/event-stream']];
const HEAD = httpResponseWith({ body: textBody(''), headers: EVENTS });
const ANSWER = httpResponseWith({ body: textBody('data: one\n\n'), headers: EVENTS });

let push: (live: RequestLive) => void = () => undefined;
let stop: () => void = () => undefined;

function batch(data: readonly string[], dropped = 0): RequestLive {
    return {
        kind: 'events',
        sendId: SEND_ID,
        events: data.map((one) => ({ at: 0, data: one })),
        transferredBytes: 2048,
        dropped,
        oversized: 0,
    };
}

/** Draws the half of a send on its way and gives back the way to change how it stands. */
function draw(): (entry: SendEntry) => void {
    const onClear = (): void => undefined;
    const view = render(<SendResponse entry={SENDING} onClear={onClear} resource={RESOURCE} />, {
        wrapper: AppProviders,
    });

    return (entry) => {
        view.rerender(<SendResponse entry={entry} onClear={onClear} resource={RESOURCE} />);
    };
}

function tell(live: RequestLive): void {
    act(() => {
        push(live);
    });
}

beforeEach(() => {
    vi.spyOn(syncBridge.request, 'onLive').mockImplementation((handler) => {
        push = handler;

        return () => undefined;
    });
    stop = followLive();
    liveStore.getState().expect(SEND_ID);
});

afterEach(() => {
    cleanup();
    stop();
    liveStore.getState().reset();
    requestsStore.getState().reset();
    collectionStore.getState().reset();
    vi.restoreAllMocks();
});

/** A stream may never end, and with its tab gone nothing on screen could stop it. */
describe('an answer of events whose tab is gone', () => {
    it('is stopped as the tab closes, and only that one', () => {
        const cancel = vi.spyOn(syncBridge.request, 'cancel');

        requestsStore.getState().beginSend(RESOURCE, SEND_ID);
        tell({ kind: 'head', sendId: SEND_ID, response: HEAD });
        requestsStore.getState().beginSend(itemResource('Local', 'local', 'otro'), 'other-send');

        expect(cancel).not.toHaveBeenCalled();

        requestsStore.getState().forget(RESOURCE);

        expect(cancel.mock.calls).toEqual([[{ sendId: SEND_ID }]]);
    });

    it('is stopped when the window leaves the origin it was sent from', () => {
        const cancel = vi.spyOn(syncBridge.request, 'cancel');

        requestsStore.getState().beginSend(RESOURCE, SEND_ID);
        tell({ kind: 'head', sendId: SEND_ID, response: HEAD });
        act(dropOriginState);

        expect(cancel.mock.calls).toEqual([[{ sendId: SEND_ID }]]);
    });

    /** The tab of a deleted request stays open saying so, with nothing on it that could stop it. */
    it('is stopped when its request leaves the collection, and not before', () => {
        const cancel = vi.spyOn(syncBridge.request, 'cancel');
        const { setNodes } = collectionStore.getState();

        requestsStore.getState().beginSend(RESOURCE, SEND_ID);
        tell({ kind: 'head', sendId: SEND_ID, response: HEAD });
        setNodes([], 'another');

        expect(cancel).not.toHaveBeenCalled();

        setNodes([], 'local');

        expect(cancel.mock.calls).toEqual([[{ sendId: SEND_ID }]]);
    });

    it('is stopped as it starts when the tab closed while it was waited for', () => {
        const cancel = vi.spyOn(syncBridge.request, 'cancel');

        requestsStore.getState().beginSend(RESOURCE, SEND_ID);
        requestsStore.getState().forget(RESOURCE);

        expect(cancel).not.toHaveBeenCalled();

        tell({ kind: 'head', sendId: SEND_ID, response: HEAD });

        expect(cancel.mock.calls).toEqual([[{ sendId: SEND_ID }]]);
    });
});

describe('an answer of events, while it arrives', () => {
    it('waits as any send until the answer says it brings events', () => {
        draw();

        expect(screen.queryByRole('listbox')).toBeNull();
        expect(screen.getByRole('status').textContent).toBe('Sending');
    });

    it('shows its status, its size and each event as it comes', () => {
        draw();

        tell({ kind: 'head', sendId: SEND_ID, response: HEAD });

        expect(screen.getByText('200')).toBeVisible();
        expect(screen.getByText('Waiting for the first event')).toBeVisible();

        tell(batch(['one', 'two']));

        expect(screen.getAllByRole('option')).toHaveLength(2);
        expect(screen.getByText('2.0 kB')).toBeDefined();
    });

    it('keeps the events when the view is drawn again', () => {
        draw();
        tell({ kind: 'head', sendId: SEND_ID, response: HEAD });
        tell(batch(['one']));
        cleanup();
        draw();

        expect(screen.getByRole('option', { name: 'one' })).toBeVisible();
    });

    it('counts the time that goes by', () => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
        liveStore.getState().expect(SEND_ID);
        draw();
        tell({ kind: 'head', sendId: SEND_ID, response: HEAD });

        act(() => {
            vi.advanceTimersByTime(2000);
        });

        expect(screen.getByText('2.0 s')).toBeDefined();
        vi.useRealTimers();
    });

    it('holds no more than its ceiling however long the stream runs', () => {
        tell({ kind: 'head', sendId: SEND_ID, response: HEAD });

        for (let sent = 0; sent < 200_000; sent += 1000) {
            tell(
                batch(
                    Array.from({ length: 1000 }, (_, at) => String(sent + at)),
                    1,
                ),
            );
        }

        const heard = liveStore.getState().runs[SEND_ID]?.heard;

        expect(heard?.events).toHaveLength(LIVE_EVENTS_KEPT);
        expect(heard?.events.at(-1)?.data).toBe('199999');
        expect(heard?.dropped).toBe(200_000 - LIVE_EVENTS_KEPT + 200);
    });
});

describe('an answer of events, once it stopped arriving', () => {
    function heardThen(entry: SendEntry): void {
        const become = draw();

        tell({ kind: 'head', sendId: SEND_ID, response: HEAD });
        tell(batch(['one']));
        become(entry);
    }

    it('says the server finished and keeps what it heard', () => {
        heardThen({ response: ANSWER, sendId: SEND_ID, state: 'done' });

        expect(screen.getByRole('option', { name: 'one' })).toBeVisible();
        expect(screen.getByText('The server finished')).toBeVisible();
    });

    it('shows the body as it came once the list is set aside', () => {
        heardThen({ response: ANSWER, sendId: SEND_ID, state: 'done' });

        fireEvent.click(screen.getByRole('button', { name: 'Preview' }));

        expect(screen.queryByRole('listbox')).toBeNull();
    });

    it('says the reader stopped it, with no failure drawn', () => {
        const entry: SendEntry = {
            error: 'request-aborted',
            response: { ...ANSWER, incomplete: true },
            sendId: SEND_ID,
            state: 'failed',
        };

        heardThen(entry);

        expect(screen.getByText('You stopped it')).toBeVisible();
        expect(document.querySelector('[data-part="send-failure"]')).toBeNull();
        expect(isStoppedStream(entry)).toBe(true);
    });

    it('says it was cut off, under the band that says why', () => {
        heardThen({
            error: 'request-timeout',
            response: { ...ANSWER, incomplete: true },
            sendId: SEND_ID,
            state: 'failed',
        });

        expect(screen.getByText('It was cut off')).toBeVisible();
        expect(document.querySelector('[data-part="send-failure"]')).not.toBeNull();
    });
});
