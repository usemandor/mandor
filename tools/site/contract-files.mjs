import { cp, mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Where the repository keeps the contract of the workspace file, one folder per revision. */
const CONTRACT_DIR = 'packages/interop-formats/contract/workspace';

/** What a revision must hold for the site to point at it. */
const SCHEMA = 'workspace.schema.json';
const SUMS = 'SHA256SUMS';

const REVISION = /^\d+\.\d+\.\d+$/u;
const BY_NUMBER = new Intl.Collator('en', { numeric: true }).compare;

function newestOf(published) {
    return published.toSorted(BY_NUMBER).at(-1);
}

/** What a page of the documentation needs to point at the contract: its folder and its newest revision. */
export function contractGapsOf(siteUrl, published) {
    return { contract: `${siteUrl}schemas/`, revision: newestOf(published) };
}

/** The files of a revision, or the named failure of a revision whose folder is not there. */
async function filesOfRevision(repoRoot, revision) {
    try {
        return await readdir(join(repoRoot, CONTRACT_DIR, revision));
    } catch (cause) {
        throw new Error(
            `The published revision ${revision} has no folder at ${CONTRACT_DIR}/${revision}/.`,
            {
                cause,
            },
        );
    }
}

/** Stops, saying which revision is wrong, before the site is written with a hole in it. */
async function checkRevision(repoRoot, revision) {
    if (!REVISION.test(revision)) {
        throw new Error(`The published revision "${revision}" is not MAJOR.MINOR.PATCH.`);
    }

    const names = await filesOfRevision(repoRoot, revision);

    for (const name of [SCHEMA, SUMS]) {
        if (!names.includes(name)) {
            throw new Error(`The published revision ${revision} has no ${name}.`);
        }
    }
}

/** One revision as the index tells it: the format it is for is its major, and both files by address. */
function entryOf(revision, siteUrl) {
    const base = `${siteUrl}schemas/workspace/${revision}/`;

    return {
        revision,
        formatVersion: Number(revision.split('.')[0]),
        schema: `${base}${SCHEMA}`,
        sums: `${base}${SUMS}`,
    };
}

/**
 * Writes the contract of the workspace file into the site: each published revision as the
 * repository holds it, at `schemas/workspace/<revision>/`, and `schemas/index.json`, which lists
 * them and names the newest. Only the revisions it is told are published are served: the folder of
 * one still being written is not.
 *
 * @param {{ repoRoot: string; outDir: string; siteUrl: string; published: readonly string[] }} options
 */
export async function writeContract({ repoRoot, outDir, siteUrl, published }) {
    if (published.length === 0) {
        throw new Error('No revision of the contract is published.');
    }

    const revisions = published.toSorted(BY_NUMBER);

    for (const revision of revisions) {
        await checkRevision(repoRoot, revision);
        await cp(
            join(repoRoot, CONTRACT_DIR, revision),
            join(outDir, 'schemas/workspace', revision),
            { recursive: true },
        );
    }

    const workspace = {
        latest: newestOf(published),
        revisions: revisions.map((revision) => entryOf(revision, siteUrl)),
    };

    await mkdir(join(outDir, 'schemas'), { recursive: true });
    await writeFile(
        join(outDir, 'schemas/index.json'),
        `${JSON.stringify({ workspace }, null, 4)}\n`,
    );
}
