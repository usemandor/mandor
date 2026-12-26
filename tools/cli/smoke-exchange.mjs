import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { expectThat, outcome, startMandor } from './smoke-child.mjs';

/** What Request writes, by the id a person types: each goes out and comes back in. */
const WRITTEN = { bruno: 'Bruno', insomnia: 'Insomnia', openapi: 'OpenAPI', postman: 'Postman' };

/** What no export of the example gives: the least of each that still brings an item. */
const READ = [
    {
        app: 'sync',
        file: 'recorded.har',
        format: 'HAR',
        names: ['GET /ping'],
        text: JSON.stringify({
            log: {
                version: '1.2',
                creator: { name: 'smoke', version: '1' },
                entries: [
                    {
                        request: {
                            method: 'GET',
                            url: 'https://api.example.test/ping',
                            httpVersion: 'HTTP/1.1',
                            headers: [],
                            queryString: [],
                            cookies: [],
                            headersSize: -1,
                            bodySize: -1,
                        },
                        response: { status: 200, headers: [], content: { size: 0 } },
                    },
                ],
            },
        }),
    },
    {
        app: 'async',
        file: 'news.yaml',
        format: 'AsyncAPI',
        names: ['/news'],
        text: `asyncapi: 3.0.0
info: { title: News, version: 1.0.0 }
servers:
  main: { host: 'news.example.test', protocol: wss }
channels:
  news:
    address: /news
    messages:
      greeting: { name: greeting, payload: { type: object } }
operations:
  greet:
    action: receive
    channel: { $ref: '#/channels/news' }
`,
    },
];

/** What an import of `file` would bring into the workspace of `repo`, with nothing written. */
async function expectImport(place, { file, format, names, repo }) {
    const result = await outcome(
        startMandor(place, [
            ...['import', file, '--workspace', 'Demo', '--repo', repo],
            ...['--dry-run', '--json'],
        ]),
    );
    const brought = result.code === 0 ? JSON.parse(result.stdout) : { entries: [] };
    const found = brought.entries.map(({ name }) => name);

    expectThat(
        brought.format === format && names.every((name) => found.includes(name)),
        `mandor import reads ${names.join(' and ')} out of a document of ${format}`,
        result,
    );
}

/** The example repo again, its workspace one of Realtime: what is read there needs one. */
async function realtimeRepo(place) {
    const repo = join(place.out, 'realtime-repo');
    const workspace = join(repo, 'workspaces', 'demo', 'workspace.yaml');

    await cp(place.repo, repo, {
        filter: (path) => !path.endsWith('collections'),
        recursive: true,
    });
    await writeFile(
        workspace,
        (await readFile(workspace, 'utf8')).replace('kind: sync', 'kind: async'),
    );

    return repo;
}

/**
 * Every format, from the program as it is built. Each brings a library of its own that loads when
 * a document asks for it, so one the bundle broke fails here and in no test of the sources.
 */
export async function smokeExchange(place) {
    const folder = join(place.out, 'exchange');
    const repos = { async: await realtimeRepo(place), sync: place.repo };

    await mkdir(folder, { recursive: true });

    for (const [id, format] of Object.entries(WRITTEN)) {
        const file = join(folder, id);
        const written = await outcome(
            startMandor(place, [
                ...['export', 'Demo/Health', '--repo', place.repo],
                ...['--format', id, '--out', file],
            ]),
        );

        expectThat(written.code === 0, `mandor export writes a collection in ${format}`, written);
        await expectImport(place, { file, format, names: ['Ping', 'Echo'], repo: place.repo });
    }

    for (const { app, file, format, names, text } of READ) {
        await writeFile(join(folder, file), text);
        await expectImport(place, { file: join(folder, file), format, names, repo: repos[app] });
    }
}
