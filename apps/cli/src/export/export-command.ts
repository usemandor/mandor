import { addressTargets } from '../address/address-targets.js';
import { askedAddress } from '../address/asked-address.js';
import { oneTarget } from '../address/one-target.js';
import type { CliIo } from '../cli/cli-io.js';
import { EXIT_CODE } from '../cli/exit-code.js';
import { EXPORT_USAGE } from './export-usage.js';
import { knownRepos } from '../repos/known-repos.js';
import { repoWorkspaces } from '../repos/repo-workspaces.js';
import { checkExport } from './check-export.js';
import { exportFiles, type Exported } from './export-files.js';
import { exportOptions } from './export-options.js';
import { exportReport } from './export-report.js';
import { rest, tellNotWritten } from './tell-not-written.js';
import { writeExport } from './write-export.js';

/** What `keep` left as `{{name}}` in examples, which no reader of the document fills in. */
function tellExamples(io: CliIo, { inExamples }: Exported): void {
    if (inExamples === undefined) {
        return;
    }

    const names = inExamples.names.map((name) => `{{${name}}}`).join(', ');
    const where = `${inExamples.where.join(', ')}${rest(inExamples.more)}`;

    io.err.write(
        `Shown in examples as written: ${names}, in ${where}. Give the field an example in its schema, or use --variables resolve.\n`,
    );
}

/** A collection takes no connection unasked, as in the app: the ones it left are named. */
function tellConnections(io: CliIo, { connectionsLeft }: Exported): void {
    if (connectionsLeft === undefined) {
        return;
    }

    const names = `${connectionsLeft.names.join(', ')}${rest(connectionsLeft.more)}`;

    io.err.write(
        `Connections of the workspace left out: ${names}. A collection goes without them, as in the app: name each one the document needs with --connection, or export the whole workspace.\n`,
    );
}

/**
 * What the document holds otherwise than asked is said by name: what `resolve` left as
 * `{{name}}`, and what `keep` could only write as text.
 */
function tellLeft(io: CliIo, { unwritten, generated, asText }: Exported): void {
    const told: [string, readonly string[]][] = [
        ['Left as written, being secret, switched off or defined nowhere', unwritten],
        ['Left as written, being made anew on every send', generated],
        [
            'Written as text, being JSON only with its variables written (--variables resolve writes it as JSON)',
            asText,
        ],
    ];

    for (const [why, names] of told) {
        if (names.length > 0) {
            io.err.write(`${why}: ${names.join(', ')}.\n`);
        }
    }
}

/** Writes the document, or with `--check` compares it with what is there. */
async function delivered(
    io: CliIo,
    files: Exported['files'],
    { check, format, out }: ReturnType<typeof exportOptions>,
): Promise<number> {
    if (check && out !== null) {
        return checkExport(io, files, out);
    }

    await writeExport(io, files, format, out);

    return EXIT_CODE.passed;
}

/**
 * `mandor export`: what the app exports, taken out of a workspace on this machine for a
 * pipeline or a person. The document goes to stdout, or into `--out`; what is told goes to
 * stderr. A secret is never in it: every document leaves redacted, as the window writes it.
 */
export async function exportCommand(io: CliIo, args: readonly string[]): Promise<number> {
    const options = exportOptions(args);

    if (options.help) {
        io.out.write(EXPORT_USAGE);

        return EXIT_CODE.passed;
    }

    const address = askedAddress(options, 'export');
    const repos = await knownRepos({
        appData: io.appData,
        apps: ['request', 'realtime'],
        repos: options.repos,
        origin: options.origin,
    });
    const found = await repoWorkspaces(repos, io.err);
    const target = oneTarget(await addressTargets(found, address), address.text);

    const exported = await exportFiles(target, options);
    const { files } = exported;

    io.signal.throwIfAborted();
    const report = exportReport(exported.data, exported.format);

    tellNotWritten(io, exported.format, report);
    tellLeft(io, exported);
    tellExamples(io, exported);
    tellConnections(io, exported);

    const code = await delivered(io, files, options);

    // The document is there all the same, but it lacks a model or an answer the workspace calls.
    const isWhole = report.missingModels === undefined && report.missingResponses === undefined;

    return isWhole ? code : EXIT_CODE.failed;
}
