import { EditorRail } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { SendTargetPopover } from '../../../src/renderer/outbound/components/panel/SendTargetPopover.js';
import type { OutboundTarget } from '../../../src/renderer/outbound/outbound-port.js';
import { AppProviders } from '../support/app-providers.js';

const GATEWAY: OutboundTarget = {
    environmentId: null,
    id: 'gateway',
    live: false,
    name: 'Gateway',
    transport: 'websocket',
    url: 'ws://host',
};

/** A popover whose opening lists one connection, the way a send with a choice to make does. */
function Listing() {
    const [choices, setChoices] = useState<OutboundTarget[] | null>(null);

    return (
        <SendTargetPopover
            choices={choices}
            onOpenChange={(open) => {
                setChoices(open ? [GATEWAY] : null);
            }}
        >
            {(choices ?? []).map((each) => (
                <p key={each.id}>{each.name}</p>
            ))}
        </SendTargetPopover>
    );
}

afterEach(() => {
    cleanup();
});

describe('the send button of the editor rail and the list it opens', () => {
    it('stays shut until it is pressed, then shows what it was given to list', () => {
        render(
            <EditorRail label="Editor actions">
                <Listing />
            </EditorRail>,
            { wrapper: AppProviders },
        );

        expect(screen.queryByText('Gateway')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Send' }));

        expect(screen.getByText('Gateway')).toBeTruthy();
    });
});
