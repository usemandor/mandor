import { type RequestRan, sendLoose } from '@mandor/runner';
import type { CurlRequest } from '@mandor/schema';

import type { CliIo } from '../cli/cli-io.js';
import { EXIT_CODE } from '../cli/exit-code.js';
import { SEND_USAGE } from '../cli/send-usage.js';
import { UsageError } from '../cli/usage-error.js';
import { runDeps } from '../run/run-deps.js';
import { curlCommand, type CurlCommand, readCurl, type ReadCurl } from './curl-command.js';
import { type CurlSend, curlWithFiles } from './curl-files.js';
import { curlItem } from './curl-item.js';
import { type LiveTeller, liveTeller } from './live-teller.js';
import { type OutFile, outFile, type OutResult } from './out-file.js';
import { saveSent, saveTarget } from './save-sent.js';
import { type SendOptions, sendOptions, strayOption } from './send-options.js';
import { type SendPlace, sendPlace } from './send-place.js';
import { sendReport } from './send-report.js';
import { sendWarnings, unmetWarnings } from './send-warnings.js';

/** The curl of the arguments: as written, which is what is saved, and as it is sent. */
type Command = { written: CurlRequest; named: ReadCurl['files']; send: CurlSend };

/**
 * Refuses an option of Mandor written inside the curl: curl knows none of them, and the request
 * would go out without what the person asked for.
 */
function refuseStray({ notices }: ReadCurl): void {
    const stray = notices
        .filter((notice) => notice.code === 'unknownOption')
        .map((notice) => strayOption(notice.subject ?? ''))
        .find((option) => option !== null);

    if (stray !== undefined) {
        throw new UsageError(
            `${stray} is an option of Mandor: it goes before the url. Nothing was sent.`,
        );
    }
}

/** The command read, or refused saying where the options of Mandor go. */
function writtenCurl(command: CurlCommand): ReadCurl {
    try {
        return readCurl(command);
    } catch (error) {
        if (error instanceof UsageError) {
            throw new UsageError(`${error.message} The options of Mandor go before the curl.`, {
                cause: error,
            });
        }

        throw error;
    }
}

async function commandOf(io: CliIo, { command, separated }: SendOptions): Promise<Command> {
    if (command.length === 0) {
        throw new UsageError('mandor send takes a url or a curl command.');
    }

    const curl = await curlCommand(command, io.stdin);
    const read = writtenCurl(curl);

    if (!separated) {
        refuseStray(read);
    }

    const source = { stdin: io.stdin, signal: io.signal, commandFromStdin: command[0] === '-' };
    const send = await curlWithFiles(curl, read, source);

    return { written: read.request, named: read.files, send };
}

/** A program reads one document at the end, and a body that goes to a file is not shown. */
function tellerOf(io: CliIo, json: boolean, file: OutFile | null): LiveTeller | undefined {
    return json || file !== null ? undefined : liveTeller(io);
}

async function sent(
    io: CliIo,
    where: SendPlace,
    { files, request }: CurlSend,
    { out, live }: { out: OutFile | null; live: LiveTeller | undefined },
): Promise<RequestRan> {
    const hooks = { onEvent: () => undefined, interrupt: () => undefined, caPaths: [] };
    // `--max-time` is how long the whole exchange may take, as it is in curl.
    const timed = request.settings.timeoutMs !== undefined;
    const deps = {
        ...runDeps(io, { ...hooks, host: where.host }),
        live: live === undefined ? undefined : { ...live, timed },
    };
    const { workspaceId, environmentId, variables } = where;
    const input = {
        workspaceId,
        environmentId,
        variables,
        request: curlItem(request),
        onBody: out?.onBody,
    };
    const result = await sendLoose(deps, { ...where.place, files }, input, io.signal);

    if (!result.ok) {
        throw new Error(result.error.message);
    }

    return result.value;
}

/** 0 when a whole answer came, whatever its status, and was written where `--out` said. */
function exitOf(io: CliIo, { step, response }: RequestRan, out: OutResult): number {
    if (io.signal.aborted) {
        return EXIT_CODE.cancelled;
    }

    const unwritten = out !== null && 'failed' in out;
    const whole = step.error === null && response !== null && response.incomplete !== true;

    return whole && !unwritten ? EXIT_CODE.passed : EXIT_CODE.failed;
}

/**
 * `mandor send`: sends a url or a curl command without creating anything, tells the answer and,
 * with `--save`, keeps the request. It goes out as a request of `mandor run` does.
 */
export async function sendCommand(io: CliIo, args: readonly string[]): Promise<number> {
    const options = sendOptions(args);

    if (options.help) {
        io.out.write(SEND_USAGE);

        return EXIT_CODE.passed;
    }

    const { written, named, send } = await commandOf(io, options);
    const saving = await saveTarget(io, options);
    const where = await sendPlace(io, options);
    const target = options.out ?? send.output;
    const file = target === null ? null : outFile(target);
    const live = tellerOf(io, options.json, file);

    try {
        const ran = await sent(io, where, send, { out: file, live });
        const out = (await file?.close(ran.response !== null)) ?? null;
        const keep = saving !== null && !io.signal.aborted;
        const saved = keep ? await saveSent(saving, written) : null;
        const unmet = unmetWarnings({ out: options.out, output: send.output, named, saved });
        const warnings = [...sendWarnings(ran.step, send.notices), ...unmet];

        sendReport(io, options.json, { ran, warnings, out, saved, streamed: live?.started() });

        return exitOf(io, ran, out);
    } finally {
        await where.drop();
    }
}
