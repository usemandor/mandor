import { describe, expect, it } from 'vitest';

import {
    CONNECTION_TRANSPORTS,
    SCHEME_RULE,
    urlMatchesTransport,
    writtenSchemesOf,
} from '../../src/index.js';

describe('the schemes of a transport', () => {
    it('are written as a person writes them', () => {
        expect(writtenSchemesOf('mqtt')).toBe('mqtt://, mqtts://, ws://, wss://');
        expect(writtenSchemesOf('sse')).toBe('http://, https://');
    });

    it('are the very ones a url is held to', () => {
        for (const transport of CONNECTION_TRANSPORTS) {
            const named = writtenSchemesOf(transport).split(', ');

            expect(named.every((scheme) => urlMatchesTransport(transport, `${scheme}host`))).toBe(
                true,
            );
        }
    });

    it('name every transport in the rule that travels in English', () => {
        for (const transport of CONNECTION_TRANSPORTS) {
            expect(SCHEME_RULE).toContain(`${transport} dials ${writtenSchemesOf(transport)}`);
        }
    });
});
