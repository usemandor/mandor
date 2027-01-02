import {
    type Connection,
    connectionSchema,
    createEnvironment,
    GRPC_MESSAGE_ITEM_KIND,
    MESSAGE_ITEM_KIND,
    MQTT_MESSAGE_ITEM_KIND,
    OPERATION_ITEM_KIND,
    SOCKETIO_MESSAGE_ITEM_KIND,
    STOMP_MESSAGE_ITEM_KIND,
    type Variable,
} from '@mandor/schema';
import {
    createConnection,
    writeDefaultEnvironment,
    writeEnvironment,
    writeItem,
} from '@mandor/store-fs';
import { expect } from 'vitest';
import { z } from 'zod';

import { type CliFixture, startCliFixture } from './cli-fixture.js';
import { type McpSession, startMcpSession } from './mcp-session.js';
import { openedSince } from './opened-since.js';
import { SECRET } from './runs.js';

const REALTIME = 'chat';

/** The kind of saved item each transport sends. */
const KINDS = {
    message: MESSAGE_ITEM_KIND,
    socketio: SOCKETIO_MESSAGE_ITEM_KIND,
    mqtt: MQTT_MESSAGE_ITEM_KIND,
    stomp: STOMP_MESSAGE_ITEM_KIND,
    grpc: GRPC_MESSAGE_ITEM_KIND,
    operation: OPERATION_ITEM_KIND,
} as const;

const CLOSURE = z.object({ code: z.number(), reason: z.string() });

/** What `test_connection` answers, as far as the tests read it. */
export const REPORT = z.object({
    opened: z.boolean(),
    url: z.string().optional(),
    environment: z.string().nullable(),
    error: z
        .object({ reason: z.string(), message: z.string(), closure: CLOSURE.optional() })
        .optional(),
    secretsOff: z.string().optional(),
    secretsWithheld: z.array(z.string()).optional(),
    secretsHint: z.string().optional(),
    sent: z.array(
        z.object({
            id: z.string(),
            name: z.string(),
            contract: z.object({ result: z.string() }).optional(),
            error: z.string().optional(),
        }),
    ),
    frames: z.array(
        z.object({
            direction: z.string(),
            ms: z.number(),
            data: z.string(),
            cut: z.boolean().optional(),
            binary: z.boolean().optional(),
            event: z.string().optional(),
            id: z.string().optional(),
            replyTo: z.string().optional(),
            timedOut: z.boolean().optional(),
            lost: z.boolean().optional(),
            unsent: z.boolean().optional(),
            grpc: z
                .object({
                    frame: z.string(),
                    callId: z.string(),
                    method: z.string(),
                    status: z
                        .object({ code: z.number(), name: z.string(), source: z.string() })
                        .optional(),
                })
                .optional(),
            message: z.string().optional(),
            operationId: z.string().optional(),
            qos: z.number().optional(),
            subscription: z.string().optional(),
            subscribedTo: z.string().optional(),
            refused: z.boolean().optional(),
            contract: z
                .object({
                    message: z.string().optional(),
                    result: z.string(),
                    tried: z.number().optional(),
                })
                .optional(),
        }),
    ),
    passed: z.boolean(),
    verified: z.boolean(),
    failure: z.string().nullable(),
    tests: z.array(
        z.object({
            event: z.string(),
            name: z.string(),
            passed: z.boolean(),
            message: z.string().optional(),
        }),
    ),
    testsOmitted: z.number().optional(),
    ended: z.string().optional(),
    closure: CLOSURE.optional(),
    skippedScripts: z.array(z.string()).optional(),
    scriptNotes: z.array(z.looseObject({ event: z.string() })).optional(),
    durationMs: z.number(),
});

type Report = z.infer<typeof REPORT>;

/** A machine whose Realtime workspace takes the connections and saved items a test writes. */
export type ConnectionFixture = {
    cli: CliFixture;
    session: McpSession;
    connection: (id: string, fields: Partial<Connection>) => Promise<void>;
    /** A saved item under `saved/`, answering the id `send` takes. */
    saved: (path: string, kind: keyof typeof KINDS, body: object) => Promise<string>;
    /** The default environment of the Realtime workspace. */
    environment: (variables: Variable[]) => Promise<void>;
    /**
     * Calls `test_connection` and answers its report, checking that nothing is left running.
     * `kept` counts the sockets a server of the test holds on its own side after the client left.
     */
    test: (input: Record<string, unknown>, kept?: number) => Promise<Report>;
    stop: () => Promise<void>;
};

type Allow = { secretsEnv?: boolean; scripts?: boolean };

export async function startConnectionFixture(allow: Allow = {}): Promise<ConnectionFixture> {
    const cli = await startCliFixture();
    const session = await startMcpSession(cli.appData, {
        allow: { execute: true, secretsEnv: true, ...allow },
        env: { MANDOR_VAR_TOKEN: SECRET, MANDOR_VAR_PASS: `pass-${SECRET}` },
    });
    const root = cli.realtimeRoot;

    return {
        cli,
        session,
        connection: async (id, fields) => {
            const connection = { id, name: id, headers: [], environmentId: null, ...fields };

            await createConnection(root, REALTIME, connectionSchema.parse(connection));
        },
        saved: async (path, kind, body) => {
            await writeItem(root, REALTIME, `saved/${path}`, {
                kind: KINDS[kind],
                name: path,
                tags: [],
                body: { ...body },
            });

            return `${REALTIME}/saved/${path}`;
        },
        environment: async (variables) => {
            await writeEnvironment(
                root,
                REALTIME,
                createEnvironment({ id: 'local', name: 'Local', variables }),
            );
            await writeDefaultEnvironment(root, REALTIME, 'local');
        },
        test: async (input, kept = 0) => {
            const before = running();
            const opened = openedSince();

            try {
                const report = await session.json('test_connection', input, REPORT);

                await settled({ ...before, sockets: before.sockets + kept }, opened.left);

                return report;
            } finally {
                opened.stop();
            }
        },
        stop: async () => {
            await session.close();
            await cli.stop();
        },
    };
}

/** The timers and the TCP sockets alive in this process, the servers of the test included. */
export function running(): { timers: number; sockets: number } {
    const resources = process.getActiveResourcesInfo();

    return {
        timers: resources.filter((each) => each === 'Timeout').length,
        sockets: resources.filter((each) => each === 'TCPSocketWrap').length,
    };
}

/**
 * Turns the loop until no more timers or sockets are alive than `before`: the end of a socket
 * reaches the server a few turns after the client is done with it. A condition, never a sleep; the
 * limit only ends a test that leaks, well under what any socket or timer of a test would last.
 * `left` names what is still open, for the failure to tell.
 */
export async function settled(
    before: ReturnType<typeof running>,
    left: () => string = () => '',
): Promise<void> {
    // A socket whose server never answers its close is cut two seconds after it.
    const limit = performance.now() + 4_000;
    const busy = () => {
        const now = running();

        return now.timers > before.timers || now.sockets > before.sockets;
    };

    while (busy() && performance.now() < limit) {
        await new Promise((resolve) => {
            setImmediate(resolve);
        });
    }

    const open = busy() ? left() : '';

    expect(running().timers, `timers left running\n${open}`).toBeLessThanOrEqual(before.timers);
    expect(running().sockets, `sockets left open\n${open}`).toBeLessThanOrEqual(before.sockets);
}
