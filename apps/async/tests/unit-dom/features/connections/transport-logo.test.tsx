import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { TransportMqttIcon, TransportSocketioIcon, TransportWebsocketIcon } from '@mandor/icons';
import { CONNECTION_TRANSPORTS, type ConnectionTransport } from '@mandor/schema';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TransportLogo } from '../../../../src/renderer/features/connections/components/transport/TransportLogo.js';

const RUNTIME_SHEET = join(process.cwd(), 'packages', 'ui', 'src', 'styles', 'runtime.css');

function draw(transport: ConnectionTransport): HTMLElement {
    const { container } = render(<TransportLogo transport={transport} />);

    const mark = container.querySelector<HTMLElement>('[data-part="transport-logo"]');

    if (mark === null) {
        throw new Error('the logo carries no mark of its own');
    }

    return mark;
}

describe('the logo of a transport', () => {
    it.each([
        ['websocket', TransportWebsocketIcon],
        ['socketio', TransportSocketioIcon],
        ['mqtt', TransportMqttIcon],
    ] as const)('draws the official mark of %s', (transport, Icon) => {
        const { container } = render(<Icon />);

        expect(draw(transport).querySelector('path')?.getAttribute('d')).toBe(
            container.querySelector('path')?.getAttribute('d'),
        );
    });

    it('names its transport so the sheet can colour it, one rule for every transport', async () => {
        const sheet = await readFile(RUNTIME_SHEET, 'utf8');

        for (const transport of CONNECTION_TRANSPORTS) {
            expect(draw(transport)).toHaveAttribute('data-transport', transport);
            expect(sheet).toContain(`[data-transport='${transport}']`);
        }
    });

    /** The logo is decoration the transport carries: no reader is asked to stop at it. */
    it('hides itself from the reader', () => {
        const mark = draw('websocket');

        expect(mark).toHaveAttribute('aria-hidden', 'true');
    });
});
