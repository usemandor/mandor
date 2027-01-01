import type { CallReport } from '../call/call-report.js';
import type { GrpcCall } from '../call/grpc-call.js';
import { singleCall } from '../call/single-call.js';
import type { GrpcChannel } from '../channel/grpc-channel.js';
import { contractFromProto } from '../contract/contract-from-proto.js';
import type { GrpcConnection } from '../network/grpc-connection.js';

import { errorOfEnd } from './error-of-end.js';
import { DEFAULT_REFLECTION_DEADLINE_MS } from './reflection-deadline.js';
import { ReflectionError } from './reflection-error.js';
import {
    type ReflectionAnswer,
    reflectionMethod,
    reflectionProto,
    type ReflectionRequest,
    type ReflectionVersion,
} from './reflection-proto.js';

export type ReflectionOptions = GrpcConnection & {
    /** For the whole reading; `DEFAULT_REFLECTION_DEADLINE_MS` unless set, zero for none. */
    deadlineMs?: number | undefined;
    /**
     * Reads only these, by full name, without asking for the list: what a send needs of a large
     * server. An empty list asks nothing.
     */
    services?: readonly string[] | undefined;
    /** Asks over this open channel instead of dialling: its connection stands in for the rest. */
    channel?: GrpcChannel | undefined;
    /** Cancels the reading at any point, connecting included. */
    signal?: AbortSignal | undefined;
};

/** One reflection call, asked one question at a time. */
export class ReflectionStream {
    private readonly call: GrpcCall;
    private readonly signal: AbortSignal | undefined;
    private readonly deadlineMs: number;
    private waiting: PromiseWithResolvers<ReflectionAnswer> | undefined;
    private failure: ReflectionError | undefined;

    constructor(options: ReflectionOptions, version: ReflectionVersion) {
        this.signal = options.signal;
        this.deadlineMs = options.deadlineMs ?? DEFAULT_REFLECTION_DEADLINE_MS;

        const asked = {
            metadata: options.metadata,
            deadlineMs: this.deadlineMs,
            contract: contractFromProto([reflectionProto(version)]),
            method: reflectionMethod(version),
            onReport: (report: CallReport) => {
                this.take(report);
            },
        };

        this.call = options.channel?.call(asked) ?? singleCall({ ...options, ...asked });
        this.signal?.addEventListener('abort', this.abort, { once: true });
    }

    ask(request: ReflectionRequest): Promise<ReflectionAnswer> {
        if (this.failure !== undefined) {
            return Promise.reject(this.failure);
        }

        const waiting = Promise.withResolvers<ReflectionAnswer>();

        this.waiting = waiting;

        // A call already closed has the report that says why on its way.
        if (this.call.writable) {
            this.call.send(JSON.stringify(request));
        }

        return waiting.promise;
    }

    dispose(): void {
        this.signal?.removeEventListener('abort', this.abort);
        this.call.dispose();
    }

    private readonly abort = (): void => {
        this.call.dispose();
        this.fail(new ReflectionError('cancelled', 'the reading was cancelled'));
    };

    private take(report: CallReport): void {
        if (report.kind === 'message') {
            this.deliver(report.json as ReflectionAnswer);
        }

        if ('reason' in report) {
            this.fail(new ReflectionError('failed', `unreadable answer: ${report.reason}`));
        }

        if ('code' in report) {
            this.fail(errorOfEnd(report, this.deadlineMs));
        }
    }

    /** One answer per question: anything sent unasked is not waited for. */
    private deliver(answer: ReflectionAnswer): void {
        this.waiting?.resolve(answer);
        this.waiting = undefined;
    }

    private fail(error: ReflectionError): void {
        this.failure ??= error;
        this.waiting?.reject(this.failure);
        this.waiting = undefined;
    }
}
