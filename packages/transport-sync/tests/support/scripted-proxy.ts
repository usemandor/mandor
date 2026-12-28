import net, { type AddressInfo } from 'node:net';

export type ScriptedProxy = {
    /** `127.0.0.1:<port>`. */
    address: string;
    close(): Promise<void>;
};

/**
 * A proxy that says its lines and nothing else: one for each piece the client sends, and then it
 * hangs up. None at all cuts the connection on the first piece.
 */
export async function startScriptedProxy(replies: readonly Buffer[]): Promise<ScriptedProxy> {
    const open = new Set<net.Socket>();
    const server = net.createServer((client) => {
        const left = [...replies];

        open.add(client);
        client.on('close', () => open.delete(client));
        client.on('error', () => undefined);
        client.on('data', () => {
            const reply = left.shift();

            if (reply === undefined) {
                client.destroy();

                return;
            }

            if (left.length === 0) {
                client.end(reply);

                return;
            }

            client.write(reply);
        });
    });

    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });

    return {
        address: `127.0.0.1:${String((server.address() as AddressInfo).port)}`,
        close: () =>
            new Promise<void>((resolve) => {
                for (const socket of open) {
                    socket.destroy();
                }

                server.close(() => {
                    resolve();
                });
            }),
    };
}
