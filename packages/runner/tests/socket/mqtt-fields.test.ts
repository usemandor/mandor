import { describe, expect, it } from 'vitest';

import { mqttFieldsOf, userPropertiesOf } from '../../src/socket/mqtt-fields.js';

function resolve(text: string): string {
    return text.replaceAll('{{name}}', 'lamp');
}

describe('what an MQTT connection is dialed with', () => {
    it('is nothing for a connection of another transport, whatever group it kept', () => {
        expect(
            mqttFieldsOf({ transport: 'websocket', mqtt: { clientId: 'a' } }, undefined, resolve),
        ).toEqual({});
    });

    it('is an empty group when the file writes none, the credentials of Basic aside', () => {
        const pair = { username: 'ana', password: 's3cret' };

        expect(mqttFieldsOf({ transport: 'mqtt' }, pair, resolve)).toEqual({ mqtt: pair });
    });

    it('resolves what is written as text and passes the rest as saved', () => {
        const fields = mqttFieldsOf(
            {
                transport: 'mqtt',
                mqtt: {
                    version: '3.1.1',
                    clientId: 'device-{{name}}',
                    cleanStart: false,
                    sessionExpirySeconds: 60,
                    keepaliveSeconds: 0,
                    alpn: ['mqtt'],
                    will: {
                        topic: 'gone/{{name}}',
                        payload: '{{name}} left',
                        qos: 1,
                        retain: true,
                        delaySeconds: 5,
                    },
                    userProperties: [
                        { enabled: true, key: 'who', value: '{{name}}' },
                        { enabled: false, key: 'off', value: 'x' },
                    ],
                },
            },
            { username: '', password: 'token' },
            resolve,
        );

        expect(fields.mqtt).toEqual({
            version: '3.1.1',
            clientId: 'device-lamp',
            cleanSession: false,
            sessionExpirySeconds: 60,
            keepaliveSeconds: 0,
            alpn: ['mqtt'],
            password: 'token',
            will: {
                topic: 'gone/lamp',
                message: 'lamp left',
                qos: 1,
                retain: true,
                delaySeconds: 5,
            },
            userProperties: [['who', 'lamp']],
        });
    });

    it('publishes no will that names no topic, and offers no empty list', () => {
        const fields = mqttFieldsOf(
            { transport: 'mqtt', mqtt: { will: { topic: '', payload: 'x' }, alpn: [] } },
            undefined,
            resolve,
        );

        expect(fields.mqtt).toEqual({});
    });

    it('leaves out a row of properties with no name', () => {
        const rows = [{ enabled: true, key: '', value: 'x' }];

        expect(userPropertiesOf(rows, resolve)).toEqual([]);
    });
});
