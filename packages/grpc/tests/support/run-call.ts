import type { CallEnd, CallReport } from '../../src/call/call-report.js';
import type { GrpcCallOptions } from '../../src/call/call-options.js';
import type { GrpcCall } from '../../src/call/grpc-call.js';
import { singleCall } from '../../src/call/single-call.js';

import { ECHO, echoMethod, type EchoName } from './echo-contract.js';

export type Run = {
    call: GrpcCall;
    reports: CallReport[];
    end: Promise<CallEnd>;
    /** Resolves with the first report of the kind, past or to come. */
    first: <K extends CallReport['kind']>(kind: K) => Promise<Extract<CallReport, { kind: K }>>;
};

type Options = Partial<Omit<GrpcCallOptions, 'url' | 'method' | 'onReport'>> & {
    url: string;
    onReport?: GrpcCallOptions['onReport'];
};

/** Follows the reports of the call that `start` makes. */
export function runOn(
    start: (onReport: GrpcCallOptions['onReport']) => GrpcCall,
    also?: GrpcCallOptions['onReport'],
): Run {
    const reports: CallReport[] = [];
    const waiting: ((report: CallReport) => void)[] = [];
    const call = start((report) => {
        reports.push(report);
        waiting.forEach((take) => {
            take(report);
        });

        return also?.(report);
    });

    function first<K extends CallReport['kind']>(kind: K) {
        return new Promise<Extract<CallReport, { kind: K }>>((resolve) => {
            const take = (report: CallReport) => {
                if (report.kind === kind) {
                    resolve(report as Extract<CallReport, { kind: K }>);
                }
            };

            reports.forEach(take);
            waiting.push(take);
        });
    }

    return { call, reports, first, end: first('end') };
}

export function runCall(name: EchoName, options: Options): Run {
    return runOn(
        (onReport) =>
            singleCall({
                contract: ECHO,
                method: echoMethod(name),
                includeDefaults: false,
                ...options,
                onReport,
            }),
        options.onReport,
    );
}

/** What arrived, as the JSON of each message. */
export function messagesOf(reports: readonly CallReport[]): unknown[] {
    return reports.flatMap((report) => (report.kind === 'message' ? [report.json] : []));
}
