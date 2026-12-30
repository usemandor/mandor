import { readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { WORKSPACE_CONTRACT_REVISION } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { CURL_USAGE } from '../../../src/cli/curl-usage.js';
import { RUN_USAGE } from '../../../src/cli/run-usage.js';
import { SEND_USAGE } from '../../../src/cli/send-usage.js';
import {
    IMPORT_USAGE,
    LIST_USAGE,
    MAIN_USAGE,
    MCP_USAGE,
    SCHEMA_USAGE,
    VALIDATE_USAGE,
} from '../../../src/cli/usage.js';
import { EXPORT_USAGE } from '../../../src/export/export-usage.js';
import { INIT_USAGE } from '../../../src/init/init-usage.js';
import { TOOL_USAGE } from '../../../src/tool/tool-usage.js';
import { workspaceFileReport } from '../../../src/validate/workspace-file-report.js';
import { startMcpSession } from '../support/mcp-session.js';

/** The skill as `npx skills add usemandor/mandor` finds it, through `skills.sh.json`. */
const SKILL_DIR = fileURLToPath(
    new URL('../../../../../plugins/mandor/skills/mandor', import.meta.url),
);

/** The help of each command: what the reference of the CLI is held against. */
const USAGES: Record<string, string> = {
    curl: CURL_USAGE,
    export: EXPORT_USAGE,
    import: IMPORT_USAGE,
    init: INIT_USAGE,
    ls: LIST_USAGE,
    mcp: MCP_USAGE,
    run: RUN_USAGE,
    schema: SCHEMA_USAGE,
    send: SEND_USAGE,
    tool: TOOL_USAGE,
    validate: VALIDATE_USAGE,
};

function flagsOf(text: string): string[] {
    return [...new Set(text.match(/--[a-z][a-z-]*[a-z]/gu) ?? [])];
}

/** The skill as an agent reads it, and the frontmatter that tells the agent when to read it. */
async function skill(): Promise<{ name: string; description: string; text: string }> {
    const text = await readFile(join(SKILL_DIR, 'SKILL.md'), 'utf8');
    const front = /^---\nname: (?<name>.+)\ndescription: (?<description>.+)\n---\n/u.exec(text);

    return {
        name: front?.groups?.['name'] ?? '',
        description: front?.groups?.['description'] ?? '',
        text,
    };
}

/** The tools of the server when everything is allowed. */
async function offered(): Promise<string[]> {
    const session = await startMcpSession(join(tmpdir(), 'mandor-skill-no-app-data'), {
        allow: { execute: true, secretsEnv: true, scripts: true },
    });
    const { tools } = await session.client.listTools();

    await session.close();

    return tools.map(({ name }) => name);
}

async function reference(name: string): Promise<string> {
    return readFile(join(SKILL_DIR, 'references', name), 'utf8');
}

/** The blocks of one language in a text of markdown, each without its fences. */
function blocksOf(text: string, language: string): string[] {
    return [...text.matchAll(/^```(?<language>\w+)\n(?<code>[\s\S]*?)^```$/gmu)]
        .filter(({ groups }) => groups?.['language'] === language)
        .map(({ groups }) => groups?.['code'] ?? '');
}

describe('the skill an agent learns mandor from', () => {
    /** Agents find a skill by these two fields; past 1024 characters a description is cut. */
    it('is named mandor, and says when to use it in one description', async () => {
        const { name, description } = await skill();

        expect(name).toBe('mandor');
        expect(description.length).toBeGreaterThan(100);
        expect(description.length).toBeLessThanOrEqual(1024);
    });

    /** A tool the skill never names is one an agent does not know it has. */
    it('names every tool the server offers when everything is allowed', async () => {
        const { text } = await skill();

        expect((await offered()).filter((name) => !text.includes(`\`${name}\``))).toEqual([]);
    });

    /** A tool the skill makes up is a call that fails. Every tool has a `_`, as no field does. */
    it('names no tool the server does not have', async () => {
        const files = await readdir(join(SKILL_DIR, 'references'));
        const texts = await Promise.all(files.map(reference));
        const written = [(await skill()).text, ...texts].join('\n');
        const named = written.matchAll(/(?:`|```json )(?<name>[a-z]+(?:_[a-z]+)+)\b/gu);
        const tools = new Set(await offered());

        expect(
            [...named]
                .map(({ groups }) => groups?.['name'] ?? '')
                .filter((name) => !tools.has(name)),
        ).toEqual([]);
    });

    it('teaches the commands of the CLI, and each flag of the server', async () => {
        const { text } = await skill();
        const file = await reference('workspace-file.md');
        const taught = ['mandor ls', 'mandor run', 'mandor import', '--allow-execute'];

        expect(
            [...taught, '--allow-secrets-env', '--allow-scripts'].filter(
                (each) => !text.includes(each),
            ),
        ).toEqual([]);
        expect(['mandor validate', 'mandor schema'].filter((each) => !file.includes(each))).toEqual(
            [],
        );
    });

    /** A flag the reference leaves out is one an agent without the server does not know it has. */
    it.each(Object.entries(USAGES))(
        'teaches the command %s, with every flag its help has',
        async (command, usage) => {
            const text = `${await reference('cli.md')}\n${(await skill()).text}`;

            expect(text).toContain(`mandor ${command}`);
            expect(flagsOf(usage).filter((flag) => !text.includes(flag))).toEqual([]);
        },
    );

    it('names every command of the program in the reference of the CLI', () => {
        const commands = MAIN_USAGE.slice(0, MAIN_USAGE.indexOf('Options:'));
        const listed = [...commands.matchAll(/^ {2}(?<name>[a-z]+) .{3,}/gmu)].map(
            ({ groups }) => groups?.['name'] ?? '',
        );

        expect(listed.sort()).toEqual(Object.keys(USAGES).sort());
    });

    /** An example with a flag its command does not take is a call that fails. */
    it('shows only commands, with flags their own help has', async () => {
        const shown = blocksOf(await reference('cli.md'), 'sh')
            .flatMap((block) => block.split('\n'))
            .filter((line) => line.startsWith('mandor '));
        const wrong = shown.filter((line) => {
            const usage = USAGES[line.split(' ')[1] ?? ''];

            return usage === undefined || flagsOf(line).some((flag) => !usage.includes(flag));
        });

        expect(shown.length).toBeGreaterThan(15);
        expect(wrong).toEqual([]);
    });

    /** A pass that nothing checked is not one an agent may report as checked: the skill says so. */
    it('teaches what a verdict means, and what to ask when that is not enough', async () => {
        const { text } = await skill();

        expect(
            [
                '### Verdict',
                '--strict',
                'strict: true',
                'verified',
                'totals.unverified',
                'skippedScripts',
            ].filter((each) => !text.includes(each)),
        ).toEqual([]);
    });

    /** Left unsaid, a contract says the client sends what the server does, and keeps the tests. */
    it('teaches who sends a message, and how to leave some out of an export', async () => {
        const realtime = await reference('realtime.md');
        const delivered = await reference('import-export.md');

        expect(
            ['"direction": "incoming"', 'action: send', '"tags": ["check"]'].filter(
                (each) => !realtime.includes(each),
            ),
        ).toEqual([]);
        expect(
            ['"excludeTags": ["check"]', '"id": "<id of', '`tags`'].filter(
                (each) => !delivered.includes(each),
            ),
        ).toEqual([]);
    });

    /** A reference no link reaches is never read, and a link to none leaves the agent guessing. */
    it('sends to each reference it ships, and to no other', async () => {
        const { text } = await skill();
        const linked = [...text.matchAll(/\]\(references\/(?<name>[\w-]+\.md)\)/gu)].map(
            ({ groups }) => groups?.['name'] ?? '',
        );
        const shipped = await readdir(join(SKILL_DIR, 'references'));

        expect([...new Set(linked)].sort()).toEqual(shipped.sort());
    });

    /** An agent starts its file from these: one the apps refuse would teach it the mistake. */
    it('shows a workspace file of each app that meets the format, with no key left out', async () => {
        const reports = blocksOf(await reference('workspace-file.md'), 'yaml').map((text) =>
            workspaceFileReport(text, true),
        );

        expect(reports.map(({ app, problems }) => ({ app, problems }))).toEqual([
            { app: 'sync', problems: [] },
            { app: 'async', problems: [] },
        ]);
    });

    /** The site publishes one folder for each revision: an old one lacks what the text teaches. */
    it('links the complete files of the contract this version writes', async () => {
        const linked = (await reference('workspace-file.md')).matchAll(
            /schemas\/workspace\/([\d.]+)\/examples\//gu,
        );

        expect([...linked].map(([, revision]) => revision)).toEqual([
            WORKSPACE_CONTRACT_REVISION,
            WORKSPACE_CONTRACT_REVISION,
        ]);
    });

    /** The CLI writes no skill anywhere: its help tells how a person installs it, if they want. */
    it.each([
        ['mandor --help', MAIN_USAGE],
        ['mandor mcp --help', MCP_USAGE],
    ])('is offered at the end of %s', (_command, usage) => {
        expect(usage.trimEnd().endsWith('npx skills add usemandor/mandor')).toBe(true);
    });
});
