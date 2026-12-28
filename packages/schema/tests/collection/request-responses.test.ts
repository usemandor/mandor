import { describe, expect, it } from 'vitest';

import { requestResponses } from '../../src/collection/request-responses.js';
import { answeringExamples } from '../../src/request/answering-examples.js';
import type { ResponseExample } from '../../src/request/request-example.js';

function response(status: string, name = status): ResponseExample {
    return { name, status, contentType: 'application/json', body: '{}' };
}

/** The levels above a request, the closest first as the chain is read. */
function levels(folder: ResponseExample[], collection: ResponseExample[]) {
    return [
        { name: 'Orders', settings: { responses: folder } },
        { name: 'Shop', settings: { responses: collection } },
        { name: 'Workspace', settings: {} },
    ];
}

function told(found: ReturnType<typeof requestResponses<{ name: string; settings: object }>>) {
    return found.map(({ example, from }) => `${example.name}@${from?.name ?? 'own'}`);
}

describe('the responses of a request', () => {
    it('gives its own first, then what the levels above hand down', () => {
        const found = requestResponses(levels([response('404')], [response('401')]), {
            examples: [response('200')],
        });

        expect(told(found)).toEqual(['200@own', '404@Orders', '401@Shop']);
    });

    it('takes each code from the closest level that has it, with all it says of it', () => {
        const found = requestResponses(
            levels(
                [response('401', 'no token'), response('401', 'token of another')],
                [response('401', 'far'), response('500')],
            ),
            { examples: [] },
        );

        expect(told(found)).toEqual(['no token@Orders', 'token of another@Orders', '500@Shop']);
    });

    it('brings down no response of a code the request has one of its own', () => {
        const found = requestResponses(levels([], [response('401'), response('500')]), {
            examples: [response('401', 'mine')],
        });

        expect(told(found)).toEqual(['mine@own', '500@Shop']);
    });

    it('brings down no response of a code the request sets aside, whatever its case', () => {
        const found = requestResponses(levels([response('4XX')], [response('401')]), {
            examples: [],
            notInheritedResponses: ['401', '4xx'],
        });

        expect(told(found)).toEqual([]);
    });

    it('takes a range and a code for two codes: an own 4XX does not cover an inherited 401', () => {
        const found = requestResponses(levels([], [response('401'), response('default')]), {
            examples: [response('4XX', 'mine')],
        });
        const keyed = found.map(({ example }, at) => ({ example, key: String(at) }));

        expect(told(found)).toEqual(['mine@own', '401@Shop', 'default@Shop']);
        expect(answeringExamples(keyed, 401, [])[0]?.example.name).toBe('401');
        expect(answeringExamples(keyed, 404, [])[0]?.example.name).toBe('mine');
    });
});
