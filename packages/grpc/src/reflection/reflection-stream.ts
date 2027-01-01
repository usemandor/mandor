import { CallClosedError } from '../call/call-closed-error.js';
import type { CallReport } from '../call/call-report.js';
import { GrpcCall } from '../call/grpc-call.js';
import { contractFromProto } from '../contract/contract-from-proto.js';
import type { GrpcConnection } from '../network/grpc-connection.js';

import { errorOfEnd } from './error-of-end.js';
import { ReflectionError } from './reflection-error.js';
import {
    type ReflectionAnswer,
    reflectionProto,
    type ReflectionRequest,
    type ReflectionVersion,
} from './reflection-proto.js';

export type ReflectionOptions = GrpcConnection & {
    deadlineMs?: number | undefined;
    /** Cancels the reading at any point, connecting included. */
    signal?: AbortSignal | undefined;
};

/** One reflection call, asked one question at a time. */
export class ReflectionStream {
    private readonly call: GrpcCall;
    private readonly signal: AbortSignal | undefined;
    private readonly answers: ReflectionAnswer[] = [];
    private waiting: PromiseWithResolvers<ReflectionAnswer> | undefined;
    private failure: ReflectionError | undefined;

    constructor(options: ReflectionOptions, version: ReflectionVersion) {
        const contract = contractFromProto([reflectionProto(version)]);
        const method = contract.services[0]?.methods[0];

        if (method === undefined) {
            throw new ReflectionError('failed', 'the reflection service has no method');
        }

        this.signal = options.signal;
        this.call = new GrpcCall({
            ...options,
            contract,
            method,
            onReport: (report) => {
                this.take(report);
            },
        });
        this.signal?.addEventListener('abort', this.abort, { once: true });
    }

    ask(request: ReflectionRequest): Promise<ReflectionAnswer> {
        const answer = this.answers.shift();

        if (answer !== undefined) {
            return Promise.resolve(answer);
        }

        if (this.failure !== undefined) {
            return Promise.reject(this.failure);
        }

        const waiting = Promise.withResolvers<ReflectionAnswer>();

        this.waiting = waiting;
        this.send(request);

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

    private send(request: ReflectionRequest): void {
        try {
            this.call.send(JSON.stringify(request));
        } catch (error) {
            // The status is in and its report on the way: that one says why.
            if (!(error instanceof CallClosedError)) {
                throw error;
            }
        }
    }

    private take(report: CallReport): void {
        if (report.kind === 'message') {
            this.deliver(report.json as ReflectionAnswer);
        }

        if ('reason' in report) {
            this.fail(new ReflectionError('failed', `unreadable answer: ${report.reason}`));
        }

        if ('code' in report) {
            this.fail(errorOfEnd(report));
        }
    }

    private deliver(answer: ReflectionAnswer): void {
        if (this.waiting === undefined) {
            this.answers.push(answer);

            return;
        }

        this.waiting.resolve(answer);
        this.waiting = undefined;
    }

    private fail(error: ReflectionError): void {
        this.failure ??= error;
        this.waiting?.reject(this.failure);
        this.waiting = undefined;
    }
}
