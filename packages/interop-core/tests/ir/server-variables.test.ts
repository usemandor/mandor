import { describe, expect, it } from 'vitest';

import type { InteropServer } from '../../src/ir/interop-document.js';
import {
    filledInNotes,
    readServerVariables,
    writtenServerVariables,
} from '../../src/ir/server-variables.js';
import { degradation } from '../../src/resource/degradation.js';

function serverOf(url: string, variables: InteropServer['variables']): InteropServer {
    return { name: 'prod', url, protocol: 'wss', security: [], variables, extras: {} };
}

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

    it('are told with the values an address written with them carries', () => {
        const server = serverOf('wss://{region}.test:{port}/{room}', {
            region: { default: 'eu' },
            port: { default: '443' },
            room: { default: '' },
            other: { default: 'x' },
        });

        expect(filledInNotes(server)).toEqual([
            degradation('serverVariablesFilled', {
                server: 'prod',
                values: 'region = eu, port = 443',
            }),
        ]);
    });

    it('are not told when the address takes no value of theirs', () => {
        expect(filledInNotes(serverOf('wss://a.test', { port: { default: '443' } }))).toEqual([]);
        expect(filledInNotes(serverOf('wss://{host}', { host: { default: '' } }))).toEqual([]);
    });
});
