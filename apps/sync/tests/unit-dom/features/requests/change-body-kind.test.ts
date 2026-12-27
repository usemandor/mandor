import { afterEach, describe, expect, it } from 'vitest';

import { changeBodyKind } from '../../../../src/renderer/features/requests/components/body/change-body-kind.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';

describe('the body set aside when its kind changes', () => {
    afterEach(() => {
        requestsStore.getState().reset();
    });

    it('is kept by request, so another one starts empty', () => {
        const written = { content: 'a', type: 'text' } as const;

        changeBodyKind('one', written, 'form');

        expect(changeBodyKind('two', { fields: [], type: 'form' }, 'text')).toEqual({
            content: '',
            type: 'text',
        });
        expect(changeBodyKind('one', { fields: [], type: 'form' }, 'text')).toEqual(written);
    });

    it('follows an example that changes its name', () => {
        changeBodyKind('before', { content: 'a', type: 'text' }, 'none');
        requestsStore.getState().moveExample('before', 'after');

        expect(changeBodyKind('after', { type: 'none' }, 'json')).toEqual({
            content: 'a',
            type: 'json',
        });
    });
});
