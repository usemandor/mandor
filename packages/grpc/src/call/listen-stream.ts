import type { ClientDuplexStream, StatusObject } from '@grpc/grpc-js';

/** What a stream says while it lasts. */
type Heard = {
    metadata: () => void;
    data: (bytes: Buffer) => void;
    /** The status came; messages may still be on their way. */
    status: () => void;
};

/** Resolves with the status once the call has one and every message was handed over. */
export async function listenStream(
    stream: ClientDuplexStream<Buffer, Buffer>,
    heard: Heard,
): Promise<StatusObject> {
    const status = new Promise<StatusObject>((resolve) => {
        stream.on('status', (result: StatusObject) => {
            heard.status();
            resolve(result);
        });
    });
    const drained = new Promise<void>((resolve) => {
        stream.on('end', resolve);
    });

    // The status says the same and more.
    stream.on('error', () => undefined);
    stream.on('metadata', heard.metadata);
    stream.on('data', heard.data);

    const [result] = await Promise.all([status, drained]);

    return result;
}
