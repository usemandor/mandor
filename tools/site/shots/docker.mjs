// Draws the pictures of the site inside the image of the local CI and brings the changed ones
// back over the tree.
//
//   npm run shots -- [scene...] [--dry]
//
// Every picture is drawn by the same Linux, the same fonts and the same Chromium wherever this
// runs, which is what makes two runs comparable pixel by pixel. `--dry` leaves the tree as it is
// and the changed pictures under .local-ci/shots. Node built-ins only: it needs no install.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

/** Every run of the local CI carries it, so one can see another still going. */
const LABEL = 'mandor.ci.run';
const RUN = `shots-${String(Date.now())}`;
const CI_IMAGE = `mandor-ci-local:${RUN}`;
const IMAGE = `mandor-ci-local:${RUN}-fonts`;
const CONTAINER = `mandor-ci-${RUN}`;

/** The processors of a hosted runner, and a window drawing on each of them. */
const JOBS = '4';
const LIMITS = ['--cpus', JOBS, '--memory', '6g', '--memory-swap', '6g', '--shm-size', '1g'];

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { dry: { type: 'boolean', default: false } },
});

function docker(args) {
    execFileSync('docker', args, { stdio: 'inherit' });
}

/** Removes what this run made; what is already gone is not an error. */
function discard(args) {
    try {
        execFileSync('docker', args, { stdio: 'ignore' });
    } catch {
        console.warn(`Could not run: docker ${args.join(' ')}`);
    }
}

function assertAlone() {
    const running = execFileSync('docker', ['ps', '-q', '--filter', `label=${LABEL}`], {
        encoding: 'utf8',
    }).trim();

    if (running !== '') {
        throw new Error(`A local CI run is still going (${running}): wait for it.`);
    }
}

/** Builds the apps and draws the scenes in a container of its own. */
function draw() {
    const scenes = positionals.map((name) => `'${name}'`).join(' ');
    const command = `npm run build && xvfb-run -a node tools/site/shots/run.mjs --jobs ${JOBS} ${scenes}`;

    docker(['build', '-f', 'tools/ci/Dockerfile', '-t', CI_IMAGE, '.']);
    docker([
        ...['build', '-f', 'tools/site/shots/Dockerfile', '--build-arg', `BASE=${CI_IMAGE}`],
        ...['-t', IMAGE, 'tools/site/shots'],
    ]);
    docker([
        ...['create', '--name', CONTAINER, '--label', `${LABEL}=${RUN}`, '--init', ...LIMITS],
        ...['--entrypoint', 'bash', IMAGE, '-c', command],
    ]);
    docker(['start', '--attach', CONTAINER]);
}

/** Brings the report, the changed pictures and what failed scenes saw out of the container. */
function collect(out) {
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    docker(['cp', `${CONTAINER}:/workspace/.local-ci/shots/.`, out]);
}

/** Puts the changed pictures over the ones of the tree. */
function write(out) {
    const site = join(out, 'site');

    if (!values.dry && existsSync(site)) {
        cpSync(site, resolve('site'), { recursive: true });
    }
}

const unsafe = positionals.filter((name) => !/^[a-z-]+$/u.test(name));

if (unsafe.length > 0) {
    throw new Error(`Not the name of a scene: ${unsafe.join(', ')}`);
}

assertAlone();

const out = resolve('.local-ci', 'shots');
let failed = false;

try {
    try {
        draw();
    } catch {
        failed = true;
    }

    collect(out);
    write(out);
} finally {
    discard(['rm', '--force', CONTAINER]);
    discard(['image', 'rm', IMAGE, CI_IMAGE]);
}

process.exitCode = failed ? 1 : 0;
