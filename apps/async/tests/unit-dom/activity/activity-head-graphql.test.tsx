import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { ActivityEntry } from '../../../src/renderer/activity/activity-entry.js';
import { ALL_SIDES, draw, openFilterMenu } from '../support/draw-activity-head.js';

/**
 * KeepaliveFilterItem and OperationFilterItems are the lines the head draws for a GraphQL
 * connection: they are tested through it, where the panel hands them their state.
 */
describe('the head of the timeline of a GraphQL connection', () => {
    const PING: ActivityEntry = {
        at: 1,
        bytes: 4,
        detail: {
            at: 1,
            data: 'ping',
            direction: 'in',
            environmentId: null,
            graphql: { message: 'ping' },
        },
        id: 'ping',
        kind: 'connection-message',
    };

    function operationEntry(id: string, operationId: string, origin?: string): ActivityEntry {
        return {
            at: 1,
            bytes: 4,
            detail: {
                at: 1,
                data: 'next',
                direction: 'in',
                environmentId: null,
                graphql: { message: 'next', operationId },
                ...(origin === undefined ? {} : { origin }),
            },
            id,
            kind: 'connection-message',
        };
    }

    it('offers the keepalive only where the connection has one to show', async () => {
        draw();

        openFilterMenu();

        await screen.findByRole('menuitem', { name: 'Recibido' });

        expect(screen.queryByRole('menuitem', { name: 'Frames de keepalive' })).toBeNull();
    });

    it('asks the panel to draw the keepalive, which the timeline hides until then', async () => {
        const { onNarrowingChange } = draw(ALL_SIDES, [PING]);

        openFilterMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Frames de keepalive' }));

        expect(onNarrowingChange).toHaveBeenCalledWith({ ...ALL_SIDES, keepalive: true });
    });

    it('lists the operations of the timeline and asks to hold it to the chosen one', async () => {
        const { onNarrowingChange } = draw(ALL_SIDES, [
            operationEntry('a', 'op-1', 'Tick'),
            operationEntry('b', 'op-2'),
        ]);

        openFilterMenu();

        expect(await screen.findByRole('menuitem', { name: 'Operación anónima' })).toBeVisible();

        fireEvent.click(screen.getByRole('menuitem', { name: 'Tick' }));

        expect(onNarrowingChange).toHaveBeenCalledWith({ ...ALL_SIDES, operationId: 'op-1' });
    });

    it('lifts the hold when the operation held is chosen again', async () => {
        const { onNarrowingChange } = draw({ ...ALL_SIDES, operationId: 'op-1' }, [
            operationEntry('a', 'op-1', 'Tick'),
        ]);

        openFilterMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Tick' }));

        expect(onNarrowingChange).toHaveBeenCalledWith({ ...ALL_SIDES, operationId: null });
    });

    it('brings the keepalive back with everything else, and is idle while all is drawn', async () => {
        const { onNarrowingChange } = draw({ ...ALL_SIDES, keepalive: true }, [PING]);

        openFilterMenu();

        expect(await screen.findByRole('menuitem', { name: 'Mostrar todo' })).toHaveAttribute(
            'aria-disabled',
            'true',
        );

        expect(onNarrowingChange).not.toHaveBeenCalled();
    });

    it('offers the way back while the keepalive stands hidden', async () => {
        const { onNarrowingChange } = draw(ALL_SIDES, [PING]);

        openFilterMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Mostrar todo' }));

        expect(onNarrowingChange).toHaveBeenCalledWith({ ...ALL_SIDES, keepalive: true });
    });
});
