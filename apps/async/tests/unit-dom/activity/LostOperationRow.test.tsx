import { MessagesProvider } from '@mandor/i18n';
import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { ConnectionMessageRow } from '../../../src/renderer/activity/components/row/ConnectionMessageRow.js';
import { LostOperationRow } from '../../../src/renderer/activity/components/row/LostOperationRow.js';
import { messageEntryOf } from '../support/activity-entries.js';

const LOST = {
    data: '',
    direction: 'out',
    graphql: { message: 'lost', operationId: 'op-1' },
} as const;

/** The `operationLost` text, in the English the providers of the tests speak. */
const OPERATION_LOST =
    'Result unknown: the connection dropped before the server answered. It was not sent again.';

/** The `operationInterrupted` text, in the same English. */
const OPERATION_INTERRUPTED =
    'The connection dropped after the server answered but before the operation finished. It was not sent again.';

function lostEntry(origin?: string) {
    return messageEntryOf({ ...LOST, ...(origin === undefined ? {} : { origin }) });
}

function interruptedEntry(origin?: string) {
    return messageEntryOf({
        ...LOST,
        graphql: { message: 'interrupted', operationId: 'op-1' },
        ...(origin === undefined ? {} : { origin }),
    });
}

function draw(row: ReactElement) {
    return render(<MessagesProvider preferences={{ language: 'en' }}>{row}</MessagesProvider>);
}

describe('the row of an operation the socket lost', () => {
    it('says the result is unknown and that it was not sent again, named after the operation', () => {
        draw(<LostOperationRow end="lost" entry={lostEntry('Save order')} />);

        expect(screen.getByText(OPERATION_LOST)).toBeVisible();
        expect(screen.getByRole('img', { name: 'Save order' })).toHaveAttribute(
            'data-tone',
            'quiet',
        );
    });

    it('calls an operation nobody named an anonymous operation', () => {
        draw(<LostOperationRow end="lost" entry={lostEntry()} />);

        expect(screen.getByRole('img', { name: 'Anonymous operation' })).toBeVisible();
    });

    /** What the server never said is not an arrow in or out, and not a fault: it stays quiet. */
    it('is the row the timeline draws for the frame, with neither arrow nor weight', () => {
        draw(<ConnectionMessageRow entry={lostEntry('Save order')} />);

        expect(screen.getByText(OPERATION_LOST)).toBeVisible();
        expect(screen.getByRole('img')).toHaveAccessibleName('Save order');
        expect(screen.queryByText('0 B')).toBeNull();
    });
});

describe('the row of an operation the socket interrupted after the server answered', () => {
    it('says it dropped after the answer, and that it was not sent again, named after the operation', () => {
        draw(<LostOperationRow end="interrupted" entry={interruptedEntry('Save order')} />);

        expect(screen.getByText(OPERATION_INTERRUPTED)).toBeVisible();
        expect(screen.queryByText(OPERATION_LOST)).toBeNull();
        expect(screen.getByRole('img', { name: 'Save order' })).toHaveAttribute(
            'data-tone',
            'quiet',
        );
    });

    it('is the row the timeline draws for the frame, with no arrow', () => {
        draw(<ConnectionMessageRow entry={interruptedEntry('Save order')} />);

        expect(screen.getByText(OPERATION_INTERRUPTED)).toBeVisible();
        expect(screen.getByRole('img')).toHaveAttribute('data-tone', 'quiet');
    });
});
