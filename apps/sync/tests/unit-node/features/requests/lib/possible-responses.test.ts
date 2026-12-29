import type { ResponseExample } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { possibleResponses } from '../../../../../src/renderer/features/requests/lib/possible-responses.js';

function answer(status: string, name: string): ResponseExample {
    return { body: '', contentType: 'application/json', name, status };
}

describe('everything a request may get', () => {
    it('lists its examples in the order it writes them', () => {
        const found = possibleResponses([answer('201', 'Created'), answer('401', 'Denied')]);

        expect(found.map(({ key }) => key)).toEqual(['Created', 'Denied']);
    });

    it('tells apart two written alike', () => {
        const found = possibleResponses([answer('404', 'Gone'), answer('404', 'Gone')]);

        expect(found.map(({ key }) => key)).toEqual(['Gone', 'Gone (2)']);
    });
});
