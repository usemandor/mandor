import { editorAt } from '@mandor/ui/testing/editors-in';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useStore } from 'zustand';

import { composerEventsStore } from '../../../../src/renderer/events/composer-events-store.js';
import { ConnectionComposer } from '../../../../src/renderer/features/connections/components/strip/ConnectionComposer.js';
import { ConnectionSchema } from '../../../../src/renderer/features/connections/components/strip/ConnectionSchema.js';

import { AppProviders } from '../../support/app-providers.js';
import { EVENT } from './connection-composer.test-data.js';

type Held = { connectionId: string };

/** One side of one connection, wired to the store the way its panel wires it. */
function Payload({ connectionId }: Held) {
    const event = useStore(composerEventsStore, (state) => state.byConnection[connectionId]);

    return (
        <ConnectionComposer
            connectionId={connectionId}
            environment={undefined}
            event={event}
            onBinaryEncodingChange={() => undefined}
            onPayloadChange={(payload) => {
                composerEventsStore.getState().setPayload(connectionId, payload);
            }}
            onPayloadTypeChange={() => undefined}
            onVariablesChange={() => undefined}
            payloadType="json"
        />
    );
}

function Schema({ connectionId }: Held) {
    const event = useStore(composerEventsStore, (state) => state.byConnection[connectionId]);

    return (
        <ConnectionSchema
            broken={[]}
            connectionId={connectionId}
            event={event}
            onSchemaChange={(schema) => {
                composerEventsStore.getState().setSchema(connectionId, schema);
            }}
            payloadType="json"
        />
    );
}

const PARTS = {
    payload: { Side: Payload, set: 'setPayload' },
    schema: { Side: Schema, set: 'setSchema' },
} as const;

function held(connectionId: string, part: keyof typeof PARTS): string | undefined {
    return composerEventsStore.getState().byConnection[connectionId]?.[part];
}

afterEach(() => {
    cleanup();
    composerEventsStore.getState().reset();
});

describe('two connections on screen at once', () => {
    it.each([
        ['payload', 'free text', ''],
        ['payload', 'the same message', EVENT.eventResource],
        ['schema', 'free text', ''],
        ['schema', 'the same message', EVENT.eventResource],
    ] as const)('keeps the %s of each one apart with %s', async (part, _case, eventResource) => {
        const { Side, set } = PARTS[part];
        const read = { ...EVENT, eventResource, payload: '"leído"', schema: '"leído"' };

        composerEventsStore.getState().select('alpha', read);
        composerEventsStore.getState().select('beta', read);
        composerEventsStore.getState()[set]('alpha', '"de alpha"');

        render(
            <AppProviders>
                <Side connectionId="alpha" />
                <Side connectionId="beta" />
            </AppProviders>,
        );

        expect((await editorAt(0)).text()).toBe('"de alpha"');
        expect((await editorAt(1)).text()).toBe('"leído"');
        expect(held('alpha', part)).toBe('"de alpha"');
        expect(held('beta', part)).toBe('"leído"');
        expect(composerEventsStore.getState().byConnection['beta']?.dirty).toBe(false);
    });

    /** The first key creates the free text: the document under the caret has to stay the same one. */
    it('leaves the caret where it is when free text starts in an empty composer', async () => {
        render(
            <AppProviders>
                <Payload connectionId="alpha" />
            </AppProviders>,
        );

        (await editorAt(0)).typeOver('hola');

        expect((await editorAt(0)).text()).toBe('hola');
        expect((await editorAt(0)).caret()).toBe(4);
    });
});
