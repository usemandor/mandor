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
            { name: 'contentType', value: 'application/json' },
            { name: 'responseTopic', value: 'reply/here' },
            { name: 'correlationData', value: 'order-7' },
            { name: 'messageExpiry', value: '30 s' },
            { name: 'userProperties', value: 'tenant: one' },
        ]);
    });

    it('keeps in base64 the correlation data that spells no text', () => {
        expect(shownPropertiesOf({ correlationData: '/w==' })).toEqual([
            { name: 'correlationData', value: '/w==' },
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
