import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import {
    createRequestItem,
    GRAPHQL_REQUEST_ITEM_KIND,
    type GraphqlRequestItem,
    type RequestItem,
} from '@mandor/schema';
import { collectionDir, writeItem } from '@mandor/store-fs';

import { memoryTokenStore } from '../../../src/auth/oauth/token-store.js';
import type { CollectionRunEvent } from '../../../src/collection/collection-run.js';
import {
    runCollection,
    type CollectionRunDeps,
    type CollectionRunInput,
} from '../../../src/collection/run-collection.js';
import { type LooseSend, sendLoose } from '../../../src/collection/send-loose.js';
import type { EnvironmentPlace } from '../../../src/environment/environment-scope.js';
import { approvedScripts } from '../../request/support/approved-scripts.js';
import {
    type Route,
    SECRET,
    startSendFixture,
    TRANSPORT,
    type SendFixture,
} from '../../request/support/send-fixture.js';

export const WORKSPACE = 'payments';

/** What a run is asked: the target is required, the rest falls back to the local environment. */
type RunAsk = Partial<CollectionRunInput> & Pick<CollectionRunInput, 'path'>;

/** A local server, a workspace whose environment points at it, and runs made against it. */
export type RunFixture = {
    server: SendFixture;
    place: EnvironmentPlace;
    /** What every run told as it went, in order. */
    events: CollectionRunEvent[];
    /** What the runs wrote down: the log of whoever runs. */
    lines: [string, string][];
    /** Told the url of every request the server takes, before it answers. */
    onArrive: (arrive: (url: string) => void) => void;
    /** A request item at `path`, its fields over a blank request, carrying `tags`. */
    request: (path: string, fields?: Partial<RequestItem>, tags?: string[]) => Promise<void>;
    /** A GraphQL request item at `path`, as the file keeps it. */
    graphql: (path: string, fields: Omit<Partial<GraphqlRequestItem>, 'name'>) => Promise<void>;
    /** A file under the collections of the workspace, written as it comes. */
    file: (path: string, text: string) => Promise<void>;
    run: (
        ask: RunAsk,
        options?: { signal?: AbortSignal; deps?: Partial<CollectionRunDeps> },
    ) => ReturnType<typeof runCollection>;
    /** Sends a request that is in no collection, against the local environment unless told. */
    loose: (
        ask: Partial<LooseSend> & Pick<LooseSend, 'request'>,
        place?: Partial<EnvironmentPlace>,
    ) => ReturnType<typeof sendLoose>;
    stop: () => Promise<void>;
};

/** What a test adds to the server the run is made against: the routes it answers itself. */
type RunServer = { route?: Route };

export async function startRunFixture({ route }: RunServer = {}): Promise<RunFixture> {
    let arrive: (url: string) => void = () => undefined;
    const server = await startSendFixture(undefined, {
        route: (request, response, body) => {
            arrive(request.url ?? '');

            return route?.(request, response, body) ?? false;
        },
    });
    const place = { root: server.root, repo: 'local', readSecret: () => Promise.resolve(SECRET) };
    const events: CollectionRunEvent[] = [];
    const lines: [string, string][] = [];
    const dir = collectionDir(server.root, WORKSPACE);
    const deps: CollectionRunDeps = {
        scripts: approvedScripts().scripts,
        transport: TRANSPORT,
        oauth: { store: memoryTokenStore() },
        networkFor: () => Promise.resolve({ tls: {} }),
        logger: {
            log: (level, message) => {
                lines.push([level, message]);
            },
        },
        warn: (message) => {
            lines.push(['warn', message]);
        },
        onEvent: (event) => {
            events.push(event);
        },
    };

    return {
        server,
        place,
        events,
        lines,
        onArrive: (next) => {
            arrive = next;
        },
        request: async (path, fields = {}, tags = []) => {
            const { name, ...body } = { ...createRequestItem({ name: path }), ...fields };

            await writeItem(server.root, WORKSPACE, path, {
                kind: 'request',
                name,
                tags,
                body,
            });
        },
        graphql: async (path, fields) => {
            await writeItem(server.root, WORKSPACE, path, {
                kind: GRAPHQL_REQUEST_ITEM_KIND,
                name: path,
                tags: [],
                body: fields,
            });
        },
        file: async (path, text) => {
            const file = join(dir, path);

            await mkdir(dirname(file), { recursive: true });
            await writeFile(file, text);
        },
        run: (ask, options = {}) =>
            runCollection(
                { ...deps, ...options.deps },
                place,
                { workspaceId: WORKSPACE, environmentId: 'local', ...ask },
                options.signal ?? new AbortController().signal,
            ),
        loose: (ask, over = {}) =>
            sendLoose(
                deps,
                { ...place, ...over },
                { workspaceId: WORKSPACE, environmentId: 'local', ...ask },
                new AbortController().signal,
            ),
        stop: () => server.stop(),
    };
}
