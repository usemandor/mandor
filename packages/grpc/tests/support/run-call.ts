import type { CallEnd, CallReport } from '../../src/call/call-report.js';
import type { GrpcCallOptions } from '../../src/call/call-options.js';
import { GrpcCall } from '../../src/call/grpc-call.js';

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

export function runCall(name: EchoName, options: Options): Run {
    const reports: CallReport[] = [];
    const waiting: ((report: CallReport) => void)[] = [];
    const call = new GrpcCall({
        contract: ECHO,
        method: echoMethod(name),
        includeDefaults: false,
        ...options,
        onReport: (report) => {
            reports.push(report);
            waiting.forEach((take) => {
                take(report);
            });

            return options.onReport?.(report);
        },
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

/** What arrived, as the JSON of each message. */
export function messagesOf(reports: readonly CallReport[]): unknown[] {
    return reports.flatMap((report) => (report.kind === 'message' ? [report.json] : []));
}
