import { addressTargets } from '../address/address-targets.js';
import { askedAddress } from '../address/asked-address.js';
import { oneTarget } from '../address/one-target.js';
import type { CliIo } from '../cli/cli-io.js';
import { EXIT_CODE } from '../cli/exit-code.js';
import { EXPORT_USAGE } from './export-usage.js';
import { knownRepos } from '../repos/known-repos.js';
import { repoWorkspaces } from '../repos/repo-workspaces.js';
import { checkExport } from './check-export.js';
import { exportFiles } from './export-files.js';
import { exportOptions } from './export-options.js';
import { writeExport } from './write-export.js';

/** What `resolve` could not write is said by name: the document holds it as `{{name}}`. */
function tellUnwritten(io: CliIo, names: readonly string[]): void {
    if (names.length === 0) {
        return;
    }

    io.err.write(
        `Left as written, being secret, switched off or defined nowhere: ${names.join(', ')}.\n`,
    );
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

    const { files, unwritten } = await exportFiles(target, options);

    io.signal.throwIfAborted();
    tellUnwritten(io, unwritten);

    if (options.check && options.out !== null) {
        return checkExport(io, files, options.out);
    }

    await writeExport(io, files, options.format, options.out);

    return EXIT_CODE.passed;
}
