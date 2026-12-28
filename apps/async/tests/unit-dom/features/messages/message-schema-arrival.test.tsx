import { askArrival } from '@mandor/shell';
import type { CodeEditorHandle } from '@mandor/ui';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { act, createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { MessageSchemaPart } from '../../../../src/renderer/features/messages/components/sheet/MessageSchemaPart.js';
import { AppProviders } from '../../support/app-providers.js';

const RESOURCE = 'mandor://demo/payments/item/message/saludo';
const SCHEMA = '{ "$ref": "Order" }';

afterEach(() => {
    cleanup();
    // Any act of the person drops what was asked for.
    fireEvent.pointerDown(window);
});

describe('being taken into the schema of the sheet of a message', () => {
    it('lands the caret on the call to the model', async () => {
        askArrival({ resource: RESOURCE, part: 'schema', name: 'Order' });
        render(
            <MessageSchemaPart
                broken={[]}
                editor={createRef<CodeEditorHandle>()}
                fields={null}
                judged="{}"
                onChange={() => undefined}
                resource={RESOURCE}
                text={SCHEMA}
                unchecked={[]}
                writing
            />,
            { wrapper: AppProviders },
        );
        const editor = await editorAt(0);

        await act(() => Promise.resolve());

        expect(editor.caret()).toBe(SCHEMA.indexOf('Order') + 'Order'.length);
    });
});
