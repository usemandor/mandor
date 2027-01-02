import { allByPart } from '@mandor/ui/testing';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BrokerProperties } from '../../../src/renderer/activity/components/dock/BrokerProperties.js';
import { shownPropertiesOf } from '../../../src/renderer/activity/lib/broker-properties.js';
import { AppProviders } from '../support/app-providers.js';

const PROPERTIES = {
    contentType: 'application/json',
    correlationData: btoa('order-7'),
    messageExpirySeconds: 30,
    responseTopic: 'reply/here',
    userProperties: [['tenant', 'one'] as [string, string]],
};

describe('what travelled beside a payload (shownPropertiesOf)', () => {
    it('lists each property once, the correlation data as its text', () => {
        expect(shownPropertiesOf(PROPERTIES)).toEqual([
            { name: 'contentType', values: ['application/json'] },
            { name: 'responseTopic', values: ['reply/here'] },
            { name: 'correlationData', values: ['order-7'] },
            { name: 'messageExpiry', values: ['30 s'] },
            { name: 'userProperties', values: ['tenant: one'] },
        ]);
    });

    it('keeps in base64 the correlation data that spells no text', () => {
        expect(shownPropertiesOf({ correlationData: '/w==' })).toEqual([
            { name: 'correlationData', values: ['/w=='] },
        ]);
    });

    it('says the headers of a STOMP frame as headers, its content type only among them', () => {
        const headers = [
            ['content-type', 'application/json'],
            ['priority', '4'],
        ] as [string, string][];

        expect(shownPropertiesOf({ contentType: 'application/json', headers })).toEqual([
            { name: 'sectionHeaders', values: ['content-type: application/json', 'priority: 4'] },
        ]);
    });

    /** `Content-Type` is a header of its own in STOMP: the one the frame declared still shows. */
    it('shows the content type beside a header only spelled like it', () => {
        const headers: [string, string][] = [['Content-Type', 'application/xml']];

        expect(shownPropertiesOf({ contentType: 'text/plain', headers })).toEqual([
            { name: 'contentType', values: ['text/plain'] },
            { name: 'sectionHeaders', values: ['Content-Type: application/xml'] },
        ]);
    });

    it('takes no room for a message with none (BrokerProperties)', () => {
        render(
            <AppProviders>
                <BrokerProperties properties={undefined} />
                <BrokerProperties properties={{ responseTopic: 'reply/here' }} />
            </AppProviders>,
        );

        expect(allByPart('broker-properties')).toHaveLength(1);
        expect(allByPart('broker-property')[0]?.textContent).toBe('Response topicreply/here');
    });
});
