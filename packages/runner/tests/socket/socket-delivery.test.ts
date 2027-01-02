import { describe, expect, it } from 'vitest';

import { socketDeliveryOf } from '../../src/socket/socket-delivery.js';

function resolve(text: string): string {
    return text.replaceAll('{{id}}', '7');
}

describe('how a broker is to deliver a message', () => {
    it('says nothing the message does not', () => {
        expect(socketDeliveryOf({}, resolve)).toEqual({});
    });

    it('resolves the properties and turns the correlation data into its bytes', () => {
        const delivery = socketDeliveryOf(
            {
                qos: 2,
                retain: false,
                properties: {
                    contentType: 'application/json',
                    responseTopic: 'reply/{{id}}',
                    correlationData: 'run-{{id}}',
                    messageExpirySeconds: 0,
                    userProperties: [{ enabled: true, key: 'id', value: '{{id}}' }],
                },
            },
            resolve,
        );

        expect(delivery).toEqual({
            qos: 2,
            retain: false,
            properties: {
                contentType: 'application/json',
                responseTopic: 'reply/7',
                correlationData: new TextEncoder().encode('run-7'),
                messageExpirySeconds: 0,
                userProperties: [['id', '7']],
            },
        });
    });

    it('sends the headers of a STOMP message that are on, their templates resolved', () => {
        const headers = [
            { enabled: true, key: 'id', value: '{{id}}' },
            { enabled: false, key: 'off', value: 'x' },
        ];

        expect(socketDeliveryOf({ headers, receipt: true }, resolve)).toEqual({
            properties: { headers: [['id', '7']] },
            stomp: { receipt: true },
        });
    });

    it('sends no property for a field nobody filled', () => {
        const delivery = socketDeliveryOf(
            { properties: { contentType: '', responseTopic: '', userProperties: [] } },
            resolve,
        );

        expect(delivery).toEqual({ properties: {} });
    });

    it('says whether a STOMP server is asked for a receipt', () => {
        expect(socketDeliveryOf({ receipt: true }, resolve)).toEqual({ stomp: { receipt: true } });
        expect(socketDeliveryOf({ receipt: false }, resolve)).toEqual({
            stomp: { receipt: false },
        });
    });
});
