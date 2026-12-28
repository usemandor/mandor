// Every call the skill `plugins/mandor/skills/mandor` shows, made to the real server in the order
// it is read: `design-api.md` builds the workspaces the others go on with. A tool that changes its
// input, or an example that was never right, fails here.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { initRepo } from '@mandor/git';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { startEchoServer } from '../../../../../packages/transport-async/tests/support/echo-server.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';
import { CLIENT_SECRET, PASSWORD, startShopServer } from '../support/shop-server.js';
import { SkillAnswers } from '../support/skill-answers.js';
import { type SkillCall, skillCalls } from '../support/skill-blocks.js';

const SKILL_DIR = fileURLToPath(
    new URL('../../../../../plugins/mandor/skills/mandor', import.meta.url),
);
const ORDER = [
    'design-api',
    'requests',
    'examples',
    'models',
    'scripts',
    'environments',
    'docs',
    'realtime',
    'origins',
    'import-export',
];
const DOCUMENT = `openapi: 3.1.0
info: { title: Shop, version: 1.0.0 }
paths:
    /refunds:
        post:
            summary: Create refund
            responses: { '201': { description: Created } }
`;

/** What a send of the skill has to answer: the examples are of calls that go well. */
const GREEN: Record<string, object> = {
    send_request: { passed: true, verified: true },
    run_collection: { passed: true, totals: { unverified: 0, differs: 0 } },
    test_connection: { passed: true },
};

let fixture: CliFixture;
let session: McpSession;
let answers: SkillAnswers;
let dir: string;
const closers: (() => Promise<void>)[] = [];

function textOfReference(name: string): string {
    return readFileSync(join(SKILL_DIR, 'references', `${name}.md`), 'utf8').replaceAll(
        '\r\n',
        '\n',
    );
}

/** The folders the skill shows under `/path/to`. */
async function places(): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), 'mandor-skill-'));

    execFileSync('git', ['init', '--bare', '--initial-branch=main', join(root, 'shop-api.git')]);
    execFileSync('git', ['init', '--initial-branch=main', join(root, 'shop-code')]);
    await mkdir(join(root, 'shop'));
    await writeFile(join(root, 'openapi.yaml'), DOCUMENT);

    return root;
}

beforeAll(async () => {
    fixture = await startCliFixture();
    await initRepo(fixture.root);
    await initRepo(fixture.realtimeRoot);

    const shop = await startShopServer();
    const echo = await startEchoServer();

    closers.push(
        () => shop.close(),
        () => echo.close(),
    );
    dir = await places();
    answers = new SkillAnswers({
        'http://localhost:3000': shop.url,
        'ws://localhost:3000': echo.url,
        '/path/to': dir,
    });
    session = await startMcpSession(fixture.appData, {
        allow: { execute: true, secretsEnv: true, scripts: true },
        env: { MANDOR_VAR_CLIENTSECRET: CLIENT_SECRET, MANDOR_VAR_PASSWORD: PASSWORD },
    });
});

afterAll(async () => {
    await session.close();
    await fixture.stop();

    for (const close of closers) {
        await close();
    }

    await rm(dir, { recursive: true, force: true, maxRetries: 5 });
});

async function make({ tool, input, refused }: SkillCall): Promise<void> {
    const sent = answers.input(input);
    const answer = await session.call(tool, sent);
    const told = `${tool} ${input}\n${answer.text}`;

    if (refused !== null) {
        expect(refused, told).not.toBe('');
        expect(answer.isError, told).toBe(true);
        expect(answer.text, told).toContain(refused);

        return;
    }

    expect(answer.isError, told).toBe(false);

    const read = JSON.parse(answer.text) as Record<string, unknown>;

    expect(read, told).toMatchObject(GREEN[tool] ?? {});
    expect((read['contract'] as { result?: string } | undefined)?.result, told).not.toBe('differs');
    expect(read, told).toMatchObject(
        'saveExample' in sent ? { savedExample: { saved: true } } : {},
    );
    answers.keep(tool, sent, read);
}

describe('the calls the skill shows', () => {
    it('are all in the references run here, each with its tool', () => {
        const shipped = readdirSync(join(SKILL_DIR, 'references'))
            .map((file) => file.replace(/\.md$/u, ''))
            .filter((name) => skillCalls(textOfReference(name)).length > 0);

        expect(shipped.toSorted()).toEqual(ORDER.toSorted());
        expect(
            ORDER.flatMap((name) => skillCalls(textOfReference(name))).filter(
                ({ tool }) => tool === '',
            ),
        ).toEqual([]);
        expect(readFileSync(join(SKILL_DIR, 'SKILL.md'), 'utf8')).not.toContain('```json');
    });

    it.each(ORDER)('work as %s.md writes them', async (name) => {
        for (const call of skillCalls(textOfReference(name))) {
            await make(call);
        }
    });
});
