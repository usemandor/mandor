import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useSendChoices } from '../../../../src/renderer/outbound/hooks/useSendChoices.js';
import type { OutboundTarget } from '../../../../src/renderer/outbound/outbound-port.js';

function target(id: string, live: boolean): OutboundTarget {
    return { environmentId: null, id, live, name: id, transport: 'websocket', url: 'ws://host' };
}

const UP = target('up', true);
const ALSO_UP = target('also-up', true);
const SHUT = target('shut', false);

function pressed(found: OutboundTarget[]) {
    const onSend = vi.fn();
    const hook = renderHook(() => useSendChoices({ onSend, targets: () => found }));

    act(() => {
        hook.result.current.onOpenChange(true);
    });

    return { hook, onSend };
}

describe('the choice a send button opens', () => {
    it('sends through the one live connection without asking', () => {
        const { hook, onSend } = pressed([UP, SHUT]);

        expect(onSend).toHaveBeenCalledWith(UP);
        expect(hook.result.current.choices).toBeNull();
    });

    it('lists every connection, shut ones included, when several are up', () => {
        const { hook, onSend } = pressed([UP, SHUT, ALSO_UP]);

        expect(onSend).not.toHaveBeenCalled();
        expect(hook.result.current.choices).toEqual([UP, SHUT, ALSO_UP]);
    });

    it('lists every one when none is up, so the choice is which one to open', () => {
        const { hook } = pressed([SHUT]);

        expect(hook.result.current.choices).toEqual([SHUT]);
    });

    it('reads the connections again each time it is pressed', () => {
        const found = [UP, ALSO_UP];
        const onSend = vi.fn();
        const hook = renderHook(() => useSendChoices({ onSend, targets: () => found }));

        act(() => {
            hook.result.current.onOpenChange(true);
        });
        found.pop();
        act(() => {
            hook.result.current.onOpenChange(false);
        });
        act(() => {
            hook.result.current.onOpenChange(true);
        });

        expect(onSend).toHaveBeenCalledExactlyOnceWith(UP);
    });

    it('sends through the one picked and shuts the list', () => {
        const { hook, onSend } = pressed([UP, ALSO_UP]);

        act(() => {
            hook.result.current.pick(ALSO_UP);
        });

        expect(onSend).toHaveBeenCalledExactlyOnceWith(ALSO_UP);
        expect(hook.result.current.choices).toBeNull();
    });

    it('shuts without sending when it is closed', () => {
        const { hook, onSend } = pressed([UP, ALSO_UP]);

        act(() => {
            hook.result.current.close();
        });

        expect(onSend).not.toHaveBeenCalled();
        expect(hook.result.current.choices).toBeNull();
    });
});
