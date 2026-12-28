import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { ComposerEvent } from '../../../../../src/renderer/events/composer-events-store.js';
import { useEventBreaks } from '../../../../../src/renderer/features/connections/hooks/useEventBreaks.js';

const HELD: ComposerEvent = {
    dirty: false,
    event: '',
    eventName: 'Greet',
    eventResource: 'mandor://demo/events/event/greet',
    payload: '{}',
    payloadType: 'json',
    schema: '{"required": ["id"]}',
};

afterEach(cleanup);

describe('what the payload of the event held breaks', () => {
    it('lists what its schema asks of it', async () => {
        const { result } = renderHook(() => useEventBreaks(HELD, 'json'));

        await waitFor(() => {
            expect(result.current).toHaveLength(1);
        });
    });

    it('says nothing while the composer holds no event', () => {
        const { result } = renderHook(() => useEventBreaks(undefined, 'json'));

        expect(result.current).toEqual([]);
    });
});
