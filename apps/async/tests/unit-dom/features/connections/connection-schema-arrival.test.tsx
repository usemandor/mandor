import { askArrival } from '@mandor/shell';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import type { ComposerEvent } from '../../../../src/renderer/events/composer-events-store.js';
import { ConnectionSchema } from '../../../../src/renderer/features/connections/components/strip/ConnectionSchema.js';
import { AppProviders } from '../../support/app-providers.js';

const EVENT: ComposerEvent = {
    dirty: false,
    event: '',
    eventName: 'saludo',
    eventResource: 'mandor://demo/payments/item/message/saludo',
    payload: '{}',
    payloadType: 'json',
    schema: '{ "$ref": "Order" }',
};

afterEach(() => {
    cleanup();
    // Any act of the person drops what was asked for.
    fireEvent.pointerDown(window);
});

describe('being taken into the schema of the composed event', () => {
    it('lands the caret on the call to the model', async () => {
        render(
            <ConnectionSchema
                broken={[]}
                connectionId="c1"
                event={EVENT}
                onSchemaChange={() => undefined}
                payloadType="json"
            />,
            { wrapper: AppProviders },
        );
        const editor = await editorAt(0);

        act(() => {
            askArrival({ resource: EVENT.eventResource, part: 'schema', name: 'Order' });
        });

        expect(editor.caret()).toBe(EVENT.schema.indexOf('Order') + 'Order'.length);
    });
});
