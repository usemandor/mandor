#!/usr/bin/env node
/**
 * The built command line, run as a CI job runs it: on whatever node runs this script, against the
 * example repo in `smoke-repo/` and a server on this machine. It proves what the tests of the
 * sources cannot: that the build starts on that node, loads its worker and the engine of the
 * scripts, reads a repo from disk, writes and reads every format of the exchange, and exits with
 * the code and the report a job reads; that the license of Mandor and the notices of what it
 * bundles travel with it; and that it holds as a process: a reader that leaves early, the SIGTERM
 * of a cancelled job, an agent that leaves while its writes are in flight, and no run leaving its
 * temporary folder behind.
 *
 * Usage: `node tools/cli/smoke-cli.mjs <entry> [version]`, where `<entry>` is the `mandor.mjs` of
 * a build or of an installed package, and `[version]` the one it must say it is, when known.
 */

import { cp, mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { expectThat, outcome, startMandor } from './smoke-child.mjs';
import { smokeExchange } from './smoke-exchange.mjs';
import { smokeMcp } from './smoke-mcp.mjs';

const REPO = join(import.meta.dirname, 'smoke-repo');

/** A request under this prefix is answered 404: the example's own test then fails. */
const BROKEN = '/broken';

/** A request under this prefix is never answered: the run waits on it until it is cut. */
const SLOW = '/slow';

/** How a run cut by Ctrl+C or SIGTERM exits. */
const CANCELLED = 130;

/** The contract of the workspace file the format publishes, one folder per revision. */
const CONTRACT = join(
    import.meta.dirname,
    ...['..', '..', 'packages', 'interop-formats', 'contract', 'workspace'],
);

/** The example of Mandor Request that the latest revision of the format publishes. */
async function publishedExample() {
    const revisions = await readdir(CONTRACT);
    const [latest] = revisions.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

    return join(CONTRACT, latest, 'examples', 'request.mandor.yaml');
}

/** Runs the entry with `args` and answers how it exited and what it wrote. */
function mandor(place, args) {
    return outcome(startMandor(place, args));
}

/**
 * Answers every request with what it carried, but those under `BROKEN`, and those under `SLOW`,
 * which it holds: `held` settles once the first of them arrives.
 */
async function serve(received) {
    const { promise: held, resolve: hold } = Promise.withResolvers();
    const server = createServer((request, response) => {
        received.push(request.url ?? '');
        request.resume();
        request.on('end', () => {
            const status = request.url?.startsWith(BROKEN) === true ? 404 : 200;

            if (request.url?.startsWith(SLOW) === true) {
                hold();

                return;
            }

            response.writeHead(status, { 'content-type': 'application/json' });
            response.end(JSON.stringify({ url: request.url, headers: request.headers }));
        });
    });

    await new Promise((listening) => server.listen(0, '127.0.0.1', listening));

    return { server, held, origin: `http://127.0.0.1:${String(server.address().port)}` };
}

/** The document of `--json`, or undefined when stdout holds anything else. */
function parsedRun(stdout) {
    try {
        return JSON.parse(stdout);
    } catch {
        return undefined;
    }
}

/** A version as the program prints it: the one it must be, or any well-formed one. */
function versionLine(expected) {
    return expected === undefined
        ? /^\d+\.\d+\.\d+(?:-[\w.]+)?\n$/u
        : new RegExp(`^${expected.replaceAll('.', '\\.')}\\n$`, 'u');
}

/** The files the package carries beside the program, each with a line its text must hold. */
const BESIDE = [
    { file: 'LICENSE', holds: 'GNU AFFERO GENERAL PUBLIC LICENSE' },
    { file: 'THIRD-PARTY-NOTICES.txt', holds: 'License: ' },
];

/** The license and the notices beside the program: a copy of what it bundles owes them. */
async function carried(entry) {
    for (const { file, holds } of BESIDE) {
        const text = await readFile(join(dirname(entry), file), 'utf8').catch(() => '');

        if (!text.includes(holds)) {
            throw new Error(`The program carries no ${file} beside it, in ${dirname(entry)}.`);
        }
    }
}

/** The commands, in order: each check names what it proves when it fails. */
async function smokeCommands(place, expected) {
    const { repo, out, origin, received } = place;
    const version = await mandor(place, ['--version']);

    expectThat(
        version.code === 0 && versionLine(expected).test(version.stdout),
        `mandor --version prints ${expected ?? 'a version'}`,
        version,
    );
    await carried(place.entry);

    const listing = await mandor(place, ['ls', '--repo', repo]);

    expectThat(
        listing.code === 0 &&
            ['Demo', 'Health', 'Ping', 'Echo'].every((name) => listing.stdout.includes(name)),
        'mandor ls lists the example repo',
        listing,
    );

    const run = ['run', 'Demo/Health', '--repo', repo, '--reporter', 'junit', '--out', out];
    const passed = await mandor(place, [...run, '--var', `baseUrl=${origin}`]);
    const junit = await readFile(join(out, 'mandor-junit.xml'), 'utf8').catch(() => '');

    expectThat(
        passed.code === 0 && received.join(' ') === '/ping /echo',
        'mandor run sends Ping, then Echo with what Ping saw, and exits 0',
        passed,
    );
    expectThat(
        /tests="2"/u.test(junit) && /failures="0"/u.test(junit),
        `mandor run writes a JUnit report of two passing tests:\n${junit}`,
        passed,
    );

    const failed = await mandor(place, [...run, '--var', `baseUrl=${origin}${BROKEN}`]);

    expectThat(failed.code === 1, 'mandor run exits 1 when a test fails', failed);

    const json = await mandor(place, [
        ...['run', 'Demo/Health', '--repo', repo, '--json'],
        ...['--var', `baseUrl=${origin}`],
    ]);

    expectThat(
        json.code === 0 && parsedRun(json.stdout)?.passed === true,
        'mandor run --json writes the run as one JSON document on stdout',
        json,
    );

    const unknown = await mandor(place, ['run', 'Demo/Nothing', '--repo', repo]);

    expectThat(unknown.code === 2, 'mandor run exits 2 when the address matches nothing', unknown);
}

/**
 * The format of the workspace file, as the command line gives it: the example the format
 * publishes is valid, and the schema it prints is the one an editor reads.
 */
async function smokeFormat(place) {
    const checked = await mandor(place, ['validate', await publishedExample()]);

    expectThat(
        checked.code === 0 && checked.stdout.includes(' is valid'),
        'mandor validate exits 0 on the example the format publishes',
        checked,
    );

    const schema = await mandor(place, ['schema']);

    expectThat(
        schema.code === 0 && parsedRun(schema.stdout)?.$schema?.includes('draft-07') === true,
        'mandor schema prints the JSON Schema of the workspace file',
        schema,
    );
}

/**
 * A reader that leaves before it reads, as `mandor ls | head -1` may: what is left to say has
 * nobody to read it, and the program still exits with its code and writes no crash.
 */
async function smokeClosedPipe(place) {
    const child = startMandor(place, ['ls', '--repo', place.repo]);

    child.stdout.destroy();

    const result = await outcome(child);

    expectThat(
        result.code === 0 && result.stderr === '',
        'mandor ls exits 0, and writes no crash, when its reader leaves',
        result,
    );
}

/**
 * The SIGTERM of a cancelled job, mid-request: the run is cut, still tells what it ran and exits
 * as cancelled. Windows has no signal to send a child, whose `kill` ends it outright: there the
 * tests of the sources prove it.
 */
async function smokeSigterm(place) {
    const baseUrl = `baseUrl=${place.origin}${SLOW}`;

    if (process.platform === 'win32') {
        return;
    }

    const child = startMandor(place, [
        'run',
        'Demo/Health',
        '--repo',
        place.repo,
        '--var',
        baseUrl,
    ]);
    const ended = outcome(child);

    await place.held;
    child.kill('SIGTERM');

    const result = await ended;

    expectThat(
        result.code === CANCELLED && result.stdout.includes('Ping'),
        `mandor run cut by SIGTERM tells what it ran and exits ${String(CANCELLED)}`,
        result,
    );
}

/** Every run took its temporary folder with it, however it ended. */
async function smokeScratch(place) {
    const left = (await readdir(place.tmp)).filter((name) => name.startsWith('mandor-run-'));

    if (left.length > 0) {
        throw new Error(`A run left its temporary folder behind: ${left.join(', ')}.`);
    }
}

async function main(entry, expected) {
    const dir = await mkdtemp(join(tmpdir(), 'mandor-smoke-'));
    const received = [];
    const { server, held, origin } = await serve(received);
    const place = {
        entry: resolve(entry),
        repo: join(dir, 'repo'),
        out: join(dir, 'reports'),
        tmp: join(dir, 'tmp'),
        origin,
        received,
        held,
    };

    try {
        await cp(REPO, place.repo, { recursive: true });
        await mkdir(place.tmp);
        await smokeCommands(place, expected);
        await smokeFormat(place);
        await smokeExchange(place);
        await smokeClosedPipe(place);
        await smokeSigterm(place);
        await smokeMcp(place);
        await smokeScratch(place);
        console.log(`The command line at ${entry} passed its smoke on node ${process.version}.`);
    } finally {
        server.closeAllConnections();
        server.close();
        await rm(dir, { recursive: true, force: true, maxRetries: 5 });
    }
}

const [ENTRY, VERSION] = process.argv.slice(2);

if (ENTRY === undefined) {
    console.error('Usage: node tools/cli/smoke-cli.mjs <path to mandor.mjs> [version]');
    process.exit(2);
}

await main(ENTRY, VERSION);
