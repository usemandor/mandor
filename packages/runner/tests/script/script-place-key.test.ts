import { describe, expect, it } from 'vitest';

import { scriptAreaPrefix, scriptPlaceKey } from '../../src/script/script-place-key.js';

const PLACE = { origin: 'local', workspaceId: 'ws', environmentId: 'dev' };

function covers(area: Parameters<typeof scriptAreaPrefix>[0]): boolean {
    return scriptPlaceKey(PLACE).startsWith(scriptAreaPrefix(area));
}

describe('the key of a place where scripts set values', () => {
    it('is covered by its origin, its workspace and its environment, and by no other', () => {
        expect(covers({ origin: 'local' })).toBe(true);
        expect(covers({ origin: 'local', workspaceId: 'ws' })).toBe(true);
        expect(covers(PLACE)).toBe(true);
        expect(covers({ origin: 'other' })).toBe(false);
        expect(covers({ origin: 'local', workspaceId: 'other' })).toBe(false);
        expect(covers({ ...PLACE, environmentId: null })).toBe(false);
    });

    it('is not taken for another whose id it starts with', () => {
        expect(covers({ origin: 'loc' })).toBe(false);
        expect(covers({ origin: 'local', workspaceId: 'w' })).toBe(false);
        expect(covers({ ...PLACE, environmentId: 'de' })).toBe(false);
    });

    it('tells no environment from one with an id', () => {
        expect(scriptPlaceKey({ ...PLACE, environmentId: null })).not.toBe(scriptPlaceKey(PLACE));
    });
});
