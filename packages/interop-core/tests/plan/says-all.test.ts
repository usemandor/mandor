import { describe, expect, it } from 'vitest';

import { connectionSaysAll, environmentSaysAll } from '../../src/plan/says-all.js';

const BASE = { name: 'base', value: 'https://a.test', enabled: true, secret: false };
const BLANK_KEY = { name: 'key', value: '', enabled: true, secret: true };

describe('environmentSaysAll', () => {
    it('is so when every variable that comes is there as it comes, whatever else is', () => {
        const standing = { variables: [BLANK_KEY, BASE] };

        expect(environmentSaysAll(standing, { variables: [BASE] })).toBe(true);
        expect(environmentSaysAll(standing, { variables: [BLANK_KEY] })).toBe(true);
        expect(environmentSaysAll({ variables: [BASE] }, standing)).toBe(false);
    });

    it('is not when a variable comes with another value, or switched off', () => {
        const standing = { variables: [BASE] };

        expect(environmentSaysAll(standing, { variables: [{ ...BASE, value: 'b' }] })).toBe(false);
        expect(environmentSaysAll(standing, { variables: [{ ...BASE, enabled: false }] })).toBe(
            false,
        );
    });

    it('is not when a secret comes with its value, which no file tells to be the one kept', () => {
        const filled = { variables: [{ ...BLANK_KEY, value: 's3cr3t' }] };

        expect(environmentSaysAll(filled, filled)).toBe(false);
    });
});

describe('connectionSaysAll', () => {
    const live = { name: 'Live', transport: 'websocket', url: 'wss://a.test' };

    it('goes by every part the document says, but the name', () => {
        const standing = { ...live, name: 'Other', description: 'Mine', environmentId: 'prod' };

        expect(connectionSaysAll(standing, live)).toBe(true);
    });

    it('is not when one of those parts reads another thing, or is not there', () => {
        expect(connectionSaysAll({ ...live, url: 'wss://b.test' }, live)).toBe(false);
        expect(connectionSaysAll(live, { ...live, description: 'The live one' })).toBe(false);
    });
});
