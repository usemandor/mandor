import { type CollectionRun, type FileSupply, runCollection, type TagFilter } from '@mandor/runner';

import type { CliIo } from '../cli/cli-io.js';
import { EXIT_CODE } from '../cli/exit-code.js';
import { RUN_USAGE } from '../cli/run-usage.js';
import { UsageError } from '../cli/usage-error.js';
import { reportPlan } from '../report/report-plan.js';
import { type TerminalRun, terminalRun } from '../report/terminal-run.js';
import { terminalSummary } from '../report/terminal-summary.js';
import { makeReportFolders, writeReports } from '../report/write-reports.js';
import { knownRepos } from '../repos/known-repos.js';
import { repoWorkspaces } from '../repos/repo-workspaces.js';
import { identifiedRun } from './identified-run.js';
import { caFiles } from './ca-files.js';
import { givenFiles } from './given-files.js';
import { runDeps } from './run-deps.js';
import { runEnvironment } from './run-environment.js';
import { type RunOptions, runOptions } from './run-options.js';
import { type RunTarget, runTarget } from './run-target.js';
import { type RunValues, runValues } from './run-values.js';
import { type HostHint, hostHint, RUN_WORDS } from './unresolved-host.js';

/** The failures of a run that are the command written wrong, not a request that failed. */
const USAGE_FAILURES = new Set(['not-found', 'bad-request']);

type Prepared = {
    target: RunTarget;
    chosen: string | null;
    /** The name of the environment the run resolves against, for its heading. */
    environment: string | null;
    values: RunValues;
    caPaths: string[];
    host: HostHint;
    files: FileSupply;
};

/** Everything a run needs before its first request: its target, environment and values. */
async function prepared(io: CliIo, options: RunOptions): Promise<Prepared> {
    const caPaths = await caFiles(options.cacerts);
    const files = await givenFiles(options);
    const repos = await knownRepos({
        appData: io.appData,
        apps: ['request'],
        repos: options.repos,
        origin: options.origin,
    });
    const target = await runTarget(await repoWorkspaces(repos, io.err), options);
    const resolved = await runEnvironment(target.found, options.env);
    const { chosen, environment } = resolved;
    const values = await runValues({
        found: target.found,
        environment,
        vars: options.vars,
        env: io.env,
    });

    return {
        target,
        chosen,
        environment: environment?.name ?? null,
        values,
        caPaths,
        host: hostHint(resolved, RUN_WORDS),
        files,
    };
}

/** The tags a run keeps; none written keeps every request. */
function tagsOf({ tags, excludeTags }: RunOptions): TagFilter | undefined {
    if (tags.length === 0 && excludeTags.length === 0) {
        return undefined;
    }

    return { include: tags, exclude: excludeTags };
}

async function collectionRun(
    io: CliIo,
    terminal: TerminalRun | null,
    { target, chosen, values, caPaths, host, files, options }: Prepared & { options: RunOptions },
): Promise<CollectionRun> {
    const { repo, workspace } = target.found;
    const deps = runDeps(io, {
        onEvent: (event) => {
            terminal?.onEvent(event);
        },
        interrupt: () => {
            terminal?.interrupt();
        },
        caPaths,
        host,
    });
    const result = await runCollection(
        deps,
        {
            root: repo.root,
            repo: repo.id,
            readSecret: values.readSecret,
            handed: values.handed,
            files,
        },
        {
            workspaceId: workspace.id,
            path: target.path,
            asked: target.asked,
            environmentId: chosen,
            skipScripts: !options.scripts,
            bail: options.bail,
            strict: options.strict,
            contract: true,
            tags: tagsOf(options),
            insecure: options.insecure,
        },
        io.signal,
    );

    if (!result.ok) {
        const { code, message } = result.error;

        throw USAGE_FAILURES.has(code) ? new UsageError(message) : new Error(message);
    }

    return identifiedRun(result.value, workspace.id);
}

function exitOf(run: CollectionRun): number {
    if (run.stopped === 'cancelled') {
        return EXIT_CODE.cancelled;
    }

    return run.passed ? EXIT_CODE.passed : EXIT_CODE.failed;
}

/**
 * `mandor run`: sends what the address names, tells each request as it ends, writes the reports
 * it was asked for and exits with how it went.
 */
export async function runCommand(io: CliIo, args: readonly string[]): Promise<number> {
    const options = runOptions(args);

    if (options.help) {
        io.out.write(RUN_USAGE);

        return EXIT_CODE.passed;
    }

    const plan = reportPlan(options, io);
    const ready = await prepared(io, options);

    await makeReportFolders(plan.documents);

    const terminal =
        plan.terminal === null
            ? null
            : terminalRun(plan.terminal, {
                  workspace: ready.target.found.workspace.name,
                  environment: ready.environment,
              });

    try {
        const run = await collectionRun(io, terminal, { ...ready, options });

        if (plan.terminal !== null) {
            terminalSummary(run, plan.terminal);
        }

        await writeReports(plan.documents, run, io.out);

        return exitOf(run);
    } finally {
        terminal?.dispose();
    }
}
