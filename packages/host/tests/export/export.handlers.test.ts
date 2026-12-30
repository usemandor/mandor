import { CHANNELS } from '@mandor/ipc';
import { writeItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { everyNode, openBench, outlineOf, type ExportBench } from './export-bench.js';
import { fixtureFormat } from '../interop/fixture-format.js';

let bench: ExportBench;

beforeEach(async () => {
    bench = await openBench();
});

afterEach(async () => {
    await bench.stop();
});

describe('the outline of a workspace', () => {
    it('names the models the document would call and the workspace does not have', async () => {
        const unkept = { ...fixtureFormat.unkept, namesModels: true };
        const naming = await openBench([{ ...fixtureFormat, unkept }]);

        await writeItem(naming.dir, 'pasarela', 'pedidosentrantes/registrarpedido', {
            kind: 'message',
            name: 'registrarPedido',
            tags: [],
            body: {
                channel: 'pedidos',
                payload: '{}',
                payloadType: 'json',
                schema: '{"$ref":"Zeta"}',
            },
        });

        const answer = await outlineOf(naming);

        expect(answer.value).toMatchObject({
            missingModels: [
                { name: 'Zeta', callers: [{ path: ['pedidosEntrantes', 'registrarPedido'] }] },
            ],
        });
        await naming.stop();
    });

    it('names the shared responses the requests call and the workspace does not have', async () => {
        const writing = await openBench([{ ...fixtureFormat, unwritten: {} }]);

        await writeItem(writing.dir, 'pasarela', 'pedidosentrantes/consultar', {
            kind: 'request',
            name: 'consultar',
            tags: [],
            body: { method: 'GET', url: '/', examples: [{ $ref: 'Gone' }] },
        });

        const answer = await outlineOf(writing);

        expect(answer.value).toMatchObject({
            missingResponses: [
                { name: 'Gone', callers: [{ path: ['pedidosEntrantes', 'consultar'] }] },
            ],
        });
        await writing.stop();
    });

    it('names the workspace and lists what it holds: its connections and its collections', async () => {
        const answer = await outlineOf(bench);

        expect(answer.ok).toBe(true);
        expect(answer.value.name).toBe('Pasarela');
        expect(everyNode(answer.value.nodes).map((node) => node.label)).toEqual(
            expect.arrayContaining(['produccion', 'registrarPedido', 'consultarPedido']),
        );
    });

    it('bars, with the reason of the format, the kinds it has no place for', async () => {
        const { nodes } = (await outlineOf(bench)).value;
        const barred = everyNode(nodes).filter((node) => node.reason !== undefined);

        expect(barred.map((node) => [node.kind, node.label, node.reason])).toEqual([
            ['request', 'consultarPedido', 'messagesNotHttp'],
        ]);
    });

    it('refuses a format the app did not list', async () => {
        const answer = await bench.ipc.call(CHANNELS.exportOutline, {
            workspaceId: 'pasarela',
            format: 'openapi',
            scope: 'workspace',
        });

        expect(answer).toMatchObject({ ok: false, error: { code: 'bad-request' } });
    });

    it('refuses a request that does not name the workspace', async () => {
        const answer = await bench.ipc.call(CHANNELS.exportOutline, {});

        expect(answer).toMatchObject({ ok: false, error: { code: 'bad-request' } });
    });
});
