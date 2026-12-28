import net, { type AddressInfo } from 'node:net';

export type RawServer = {
    /** `http://127.0.0.1:<port>/` */
    url: string;
    close(): Promise<void>;
};

/**
 * A server that answers the first request of a connection with these bytes, each write apart from
 * the one before, and hangs up, whatever HTTP makes of them.
 */
export async function startRawServer(...writes: (Buffer | string)[]): Promise<RawServer> {
    async function answer(socket: net.Socket): Promise<void> {
        for (const write of writes) {
            socket.write(write);
            // timing-policy: bytes written apart reach the reader as separate chunks.
            await new Promise((resolve) => setTimeout(resolve, 5));
        }

        socket.end();
    }

    const server = net.createServer((socket) => {
        socket.on('error', () => undefined);
        socket.once('data', () => {
            void answer(socket);
        });
    });

    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });

    const { port } = server.address() as AddressInfo;

    return {
        url: `http://127.0.0.1:${String(port)}/`,
        close: () =>
            new Promise<void>((resolve) => {
                server.close(() => {
                    resolve();
                });
            }),
    };
}
