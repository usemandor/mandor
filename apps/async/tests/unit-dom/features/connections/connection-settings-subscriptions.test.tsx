import { MessagesProvider } from '@mandor/i18n';
import { createConnection, type SubscriptionEntry } from '@mandor/schema';
import { TooltipProvider } from '@mandor/ui';
import { allByPart, byPart } from '@mandor/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from 'zustand';

import { SettingsSubscriptionsSection } from '../../../../src/renderer/features/connections/components/dialog/SettingsSubscriptionsSection.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';
import {
    qosChoiceOf,
    QOS_CHOICES,
} from '../../../../src/renderer/features/connections/lib/qos-choices.js';
import {
    repeatedFilters,
    writtenSubscriptions,
} from '../../../../src/renderer/features/connections/lib/subscription-lines.js';
import { SUBSCRIPTION_TONES } from '../../../../src/renderer/features/connections/lib/subscription-tones.js';

function Holder(): ReactNode {
    const connection = useStore(connectionsStore, (state) => state.connections[0]);

    if (connection === undefined) {
        return null;
    }

    return (
        <SettingsSubscriptionsSection
            connection={connection}
            onConnectionChange={(changes) => {
                connectionsStore.getState().upsertConnection({ ...connection, ...changes });
            }}
        />
    );
}

function draw(subscriptions: SubscriptionEntry[] = []): void {
    const connection = createConnection({
        id: 'plant',
        name: 'Plant',
        transport: 'mqtt',
        url: 'mqtt://127.0.0.1:1883',
    });

    connectionsStore.getState().upsertConnection({ ...connection, subscriptions });
    render(
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>
                <Holder />
            </TooltipProvider>
        </MessagesProvider>,
    );
}

function saved(): SubscriptionEntry[] | undefined {
    return connectionsStore.getState().connections[0]?.subscriptions;
}

function filterField(): HTMLElement {
    const field = screen.getAllByRole('textbox', { name: 'Filtro de topic' }).at(-1);

    if (field === undefined) {
        throw new Error('the table draws no line');
    }

    return field;
}

function write(text: string): void {
    const field = filterField();

    field.textContent = text;
    fireEvent.input(field);
}

beforeEach(() => {
    connectionsStore.getState().reset();
});

describe('the table of subscriptions (SettingsSubscriptionsSection, useSubscriptionLines)', () => {
    it('saves a filter when its field is left, not on each key (SubscriptionFilterField)', () => {
        draw();
        write('plant/#');

        expect(saved()).toEqual([]);
        fireEvent.blur(filterField());

        expect(saved()).toEqual([{ destination: 'plant/#', enabled: true }]);
        expect(filterField().textContent).toBe('');
    });

    it('switches one off and takes it off the table (SubscriptionRow)', () => {
        draw([{ destination: 'a', enabled: true, color: 'red' }]);

        expect(byPart('subscription-swatch')).toHaveClass(SUBSCRIPTION_TONES.red);
        fireEvent.click(screen.getByRole('checkbox', { name: 'Suscribir al conectar' }));
        expect(saved()?.[0]?.enabled).toBe(false);

        fireEvent.click(screen.getByRole('button', { name: 'Quitar suscripción' }));
        expect(saved()).toEqual([]);
    });

    it('keeps what only MQTT 5 takes behind a button of the row (SubscriptionOptions)', () => {
        draw([{ destination: 'a', enabled: true }]);
        fireEvent.click(screen.getByRole('button', { name: 'Opciones de MQTT 5' }));
        fireEvent.click(screen.getByRole('switch', { name: 'Conservar la marca retain' }));

        expect(saved()?.[0]?.mqtt).toEqual({ retainAsPublished: true });
    });

    it('keeps one empty line at the end, with nothing to switch or remove (withBlankLast)', () => {
        draw([{ destination: 'a', enabled: true }]);

        expect(allByPart('subscription-row')).toHaveLength(2);
        expect(screen.getAllByRole('checkbox')).toHaveLength(1);
        expect(screen.getAllByRole('button', { name: 'Quitar suscripción' })).toHaveLength(1);
        expect(saved()).toHaveLength(1);
    });

    it('names the filters claimed twice and the levels of delivery', () => {
        const entry = { destination: 'a', enabled: true };
        const lines = [
            { entry, id: '1' },
            { entry, id: '2' },
            { entry: { destination: ' ', enabled: true }, id: '3' },
        ];

        expect([...repeatedFilters(lines)]).toEqual(['a']);
        expect(writtenSubscriptions(lines)).toHaveLength(2);
        expect(QOS_CHOICES.map(({ value }) => qosChoiceOf(value))).toEqual([0, 1, 2]);
        expect(qosChoiceOf('9')).toBe(0);
    });
});
