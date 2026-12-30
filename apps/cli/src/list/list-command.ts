import { EVERY_WORKSPACE, nameAddress } from '../address/address.js';
import { addressTargets } from '../address/address-targets.js';
import type { CliIo } from '../cli/cli-io.js';
import { EXIT_CODE } from '../cli/exit-code.js';
import { LIST_USAGE } from '../cli/usage.js';
import { UsageError } from '../cli/usage-error.js';
import { knownRepos } from '../repos/known-repos.js';
import { repoWorkspaces } from '../repos/repo-workspaces.js';
import { writeWarnings } from '../repos/write-warnings.js';
import { listingOf } from './listing.js';
import { listOptions } from './list-options.js';
import { listText } from './list-text.js';
import { withComponents } from './with-components.js';

/**
 * `mandor ls`: the workspaces of both apps on this machine and what they hold, with the ids
 * `mandor run --id` takes; as an indented tree, or as JSON for a program.
 */
export async function listCommand(io: CliIo, args: readonly string[]): Promise<number> {
    const options = listOptions(args);

    if (options.help) {
        io.out.write(LIST_USAGE);

        return EXIT_CODE.passed;
    }

    const repos = await knownRepos({
        appData: io.appData,
        apps: ['request', 'realtime'],
        repos: options.repos,
        origin: options.origin,
    });
    const address = options.address === null ? EVERY_WORKSPACE : nameAddress(options.address);
    const targets = await addressTargets(await repoWorkspaces(repos, io.err), address);
    const listing = listingOf(await Promise.all(targets.map(withComponents)));

    targets.forEach(({ found, warnings }) => {
        writeWarnings(io.err, found.repo, warnings);
    });

    if (options.address !== null && listing.length === 0) {
        throw new UsageError(
            `Nothing matches "${options.address}". Run "mandor ls" to see what there is.`,
        );
    }

    io.out.write(
        options.json
            ? `${JSON.stringify({ origins: listing }, null, 2)}\n`
            : listText(listing, io.out),
    );

    return EXIT_CODE.passed;
}
