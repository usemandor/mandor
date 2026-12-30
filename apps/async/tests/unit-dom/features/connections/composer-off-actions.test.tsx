import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ConnectionComposer } from '../../../../src/renderer/features/connections/components/strip/ConnectionComposer.js';
import { ConnectionSchema } from '../../../../src/renderer/features/connections/components/strip/ConnectionSchema.js';
import type { ComposerEvent } from '../../../../src/renderer/events/composer-events-store.js';

import { EVENT } from './connection-composer.test-data.js';

import { AppProviders } from '../../support/app-providers.js';

function composer(event: Partial<ComposerEvent>) {
    return (
        <AppProviders>
            <ConnectionComposer
                connectionId="alpha"
                environment={undefined}
                event={{ ...EVENT, ...event }}
                onBinaryEncodingChange={() => undefined}
                onPayloadChange={() => undefined}
                onPayloadTypeChange={() => undefined}
                onVariablesChange={() => undefined}
                payloadType="json"
            />
        </AppProviders>
    );
}

function schemaTab(payload: string) {
    return (
        <AppProviders>
            <ConnectionSchema
                broken={[]}
                connectionId="alpha"
                event={{ ...EVENT, payload }}
                onSchemaChange={() => undefined}
                payloadType="json"
            />
        </AppProviders>
    );
}

async function reasonOf(name: string): Promise<string> {
    const button = screen.getByRole('button', { name });

    expect(button).toHaveAttribute('aria-disabled', 'true');
    fireEvent.focus(button);

    return (await screen.findByRole('tooltip')).textContent;
}

describe('the actions of the composer with nothing to act on', () => {
    it('says there is no schema to generate the payload from, and nothing to lay out', async () => {
        render(composer({ payload: '', schema: '' }));

        await expect(reasonOf('Generate from schema')).resolves.toContain('Write a schema first');
        cleanup();
        render(composer({ payload: '', schema: '' }));
        await expect(reasonOf('Format')).resolves.toContain('Nothing is written');
    });

    it('turns the generation on by itself once the schema is put right', async () => {
        const { rerender } = render(composer({ schema: '{ "type": ' }));

        await expect(reasonOf('Generate from schema')).resolves.toContain('The schema has errors');

        rerender(composer({ schema: '{ "type": "object" }' }));

        await waitFor(() => {
            expect(
                screen.getByRole('button', { name: 'Generate from schema' }),
            ).not.toHaveAttribute('aria-disabled');
        });
    });

    it.each([
        ['', 'Write a payload first'],
        ['{ "id": ', 'The payload has errors'],
    ])('keeps the generation of the schema off over the payload %j', async (payload, reason) => {
        render(schemaTab(payload));

        await expect(reasonOf('Generate from payload')).resolves.toContain(reason);
    });

    it('turns it on over a payload that reads', () => {
        render(schemaTab('{ "id": 1 }'));

        expect(screen.getByRole('button', { name: 'Generate from payload' })).not.toHaveAttribute(
            'aria-disabled',
        );
    });
});
