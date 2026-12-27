import { describe, expect, it } from 'vitest';

import { contentOf, labelledOf } from '../../../src/openapi/export/response-content.js';
import { asWritten } from '../../../src/openapi/export/schema-components.js';

const ANSWER = { name: 'Done', status: '200', contentType: 'application/json', body: '{}' };

describe('the body of the answers of one code', () => {
    it('gives each answer its own name under the code', () => {
        const labels = labelledOf('200', [ANSWER, ANSWER, { ...ANSWER, name: '' }]);

        expect(labels.map(({ label }) => label)).toEqual(['Done', 'Done 2', 'response']);
    });

    it('is none under a code HTTP gives no body to', () => {
        const contents = ['204', '304', '101', '1XX'].map((key) =>
            contentOf(
                { key, hoisted: asWritten, told: () => undefined },
                labelledOf(key, [{ ...ANSWER, status: key }]),
            ),
        );

        expect(contents).toEqual([undefined, undefined, undefined, undefined]);
    });
});
