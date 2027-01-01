import type { GrpcCall } from '@mandor/grpc';

/** A message written to a call that has not been said sent or unsent yet. */
export type PendingMessage = { text: string; origin: string | undefined };

/** A gRPC call that is alive on a connection. */
export type LiveCall = {
    call: GrpcCall;
    callId: string;
    /** `package.Service/Method`. */
    method: string;
    origin: string | undefined;
    pending: Map<number, PendingMessage>;
    /** This side said it sends no more, and the timeline does not say so yet. */
    owesHalfClose: boolean;
};

export type CallBook = Map<string, LiveCall>;

/** Drops every call of a connection the person is done with: nothing more of them is told. */
export function forgetCalls(book: CallBook): void {
    for (const { call } of book.values()) {
        call.dispose();
    }

    book.clear();
}
