import { describe, expect, it } from 'vitest';

import { readServerVariables, writtenServerVariables } from '../../src/ir/server-variables.js';

describe('the variables of a server, as a document writes them', () => {
    it('are read with their default as text, their choices and their description', () => {
        expect(
            readServerVariables({
                env: { default: 'prod', enum: ['prod', 1], description: 'Where' },
                port: { default: 443, enum: 'none', description: 7 },
            }),
        ).toEqual({
            env: { default: 'prod', enum: ['prod', '1'], description: 'Where' },
            port: { default: '443' },
        });
    });

    it('have an empty default when the document gives none, whatever it wrote in their place', () => {
        expect(readServerVariables({ host: {}, room: 'x' })).toEqual({
            host: { default: '' },
            room: { default: '' },
        });
    });

    it('are none when the document has no such key', () => {
        expect(readServerVariables(undefined)).toEqual({});
    });

    it('are written back under their key, and with no key when there are none', () => {
        const variables = { host: { default: 'a.test' } };

        expect(writtenServerVariables(variables)).toEqual({ variables });
        expect(writtenServerVariables({})).toEqual({});
    });
});
