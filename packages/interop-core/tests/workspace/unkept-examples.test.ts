import { describe, expect, it } from 'vitest';

import { detailLossesOf, type LostDetails } from '../../src/workspace/unkept-details.js';
import { EXAMPLE_HOLDS } from '../../src/workspace/unkept-examples.js';

describe('the details of the saved answers a format may lose', () => {
    it('holds one test per detail of an answer, none true of no answers', () => {
        const held = Object.values(EXAMPLE_HOLDS).map((holds) => holds({ examples: [] }));

        expect(held).toEqual(held.map(() => false));
    });

    it('tells an answer that says what it is, and not one that says nothing', () => {
        const lost: LostDetails = { exampleDescription: 'exampleDetailsDropped' };
        const said = [{ description: 'The pet' }, { responseDescription: 'The pets' }];

        expect(said.map((example) => detailLossesOf({ examples: [example] }, lost))).toEqual([
            ['exampleDetailsDropped'],
            ['exampleDetailsDropped'],
        ]);
        expect(detailLossesOf({ examples: [{ description: '' }] }, lost)).toEqual([]);
    });

    it('tells a type header that says more than the type of the answer', () => {
        const lost: LostDetails = { exampleTypeHeader: 'exampleDetailsDropped' };
        const noteOf = (value: string) =>
            detailLossesOf(
                {
                    examples: [
                        { contentType: 'application/json', headers: [['Content-Type', value]] },
                    ],
                },
                lost,
            );

        expect(noteOf('application/json; charset=utf-8')).toEqual(['exampleDetailsDropped']);
        expect(noteOf('Application/JSON ')).toEqual([]);
    });

    it.each([
        ['a body under a code that carries none', [{ status: '204', body: 'x' }]],
        ['a schema under such a code', [{ status: '1XX', body: '', schema: '{}' }]],
        [
            'no body beside another answer of its code',
            [
                { status: '200', body: '{}' },
                { status: '200', body: '' },
            ],
        ],
    ])('tells %s', (_name, examples) => {
        const lost: LostDetails = { exampleBodyless: 'exampleDetailsDropped' };

        expect(detailLossesOf({ examples }, lost)).toEqual(['exampleDetailsDropped']);
    });

    it('says nothing of an answer with no body alone under its code', () => {
        const lost: LostDetails = { exampleBodyless: 'exampleDetailsDropped' };
        const examples = [
            { status: '204', body: '' },
            { status: '201', body: '' },
            { status: '200', body: '{}' },
        ];

        expect(detailLossesOf({ examples }, lost)).toEqual([]);
    });
});

describe('the headers of one transmission among those of a saved answer', () => {
    const lost: LostDetails = { exampleTransmission: 'headersOfTransmission' };
    const noteOf = (name: string) =>
        detailLossesOf({ examples: [{ headers: [[name, 'x']] }] }, lost);

    it('are told of an answer that keeps one', () => {
        expect(noteOf('Content-Length')).toEqual(['headersOfTransmission']);
    });

    it('are not told of an answer whose headers are of the contract', () => {
        expect(noteOf('ETag')).toEqual([]);
    });
});
