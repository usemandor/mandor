import { createConnection } from '@mandor/schema';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MqttPropertiesSection } from '../../../../../../src/renderer/features/connections/components/dialog/MqttPropertiesSection.js';
import { AppProviders } from '../../../../support/app-providers.js';

const CONNECTION = createConnection({
    id: 'plant',
    name: 'Plant',
    transport: 'mqtt',
    url: 'mqtt://127.0.0.1:1883',
    mqtt: {
        keepaliveSeconds: 30,
        userProperties: [{ enabled: true, key: 'tenant', value: 'one' }],
    },
});

function draw() {
    const onConnectionChange = vi.fn();

    render(
        <MqttPropertiesSection
            connection={CONNECTION}
            environment={undefined}
            onConnectionChange={onConnectionChange}
            onVariablesChange={vi.fn()}
        />,
        { wrapper: AppProviders },
    );

    return onConnectionChange;
}

describe('the user properties of an MQTT 5 connection (MqttPropertiesSection)', () => {
    it('lists the ones the connection carries', () => {
        draw();

        expect(screen.getByRole('table')).toHaveTextContent('tenant');
        expect(screen.getByRole('table')).toHaveTextContent('one');
    });

    it('writes an edit of them without losing the other MQTT settings', () => {
        const onConnectionChange = draw();
        const value = screen.getAllByRole('textbox').find((field) => field.textContent === 'one');

        if (value !== undefined) {
            value.textContent = 'two';
            fireEvent.input(value);
        }

        expect(onConnectionChange).toHaveBeenLastCalledWith({
            mqtt: {
                keepaliveSeconds: 30,
                userProperties: [{ enabled: true, key: 'tenant', value: 'two' }],
            },
        });
    });
});
