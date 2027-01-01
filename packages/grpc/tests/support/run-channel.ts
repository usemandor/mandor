import { afterEach } from 'vitest';

import type { ChannelOpenOptions } from '../../src/channel/channel-open-options.js';
import type { ChannelState } from '../../src/channel/channel-state.js';
import type { GrpcChannel } from '../../src/channel/grpc-channel.js';
import { openGrpcChannel } from '../../src/channel/open-grpc-channel.js';
import type { ChannelCallOptions } from '../../src/call/call-options.js';

import { ECHO, echoMethod, type EchoName } from './echo-contract.js';
import { runOn, type Run } from './run-call.js';

const opened: GrpcChannel[] = [];

afterEach(async () => {
    await Promise.all(opened.splice(0).map((channel) => channel.close()));
});

export type ChannelRun = Run & {
    /** Every `onWaiting` of the call, in order. */
    waiting: boolean[];
};

export type Opened = {
    channel: GrpcChannel;
    states: ChannelState[];
    run: (name: EchoName, options?: Partial<ChannelCallOptions>) => ChannelRun;
};

/** An open channel that is closed when the test ends. */
export async function openTestChannel(options: ChannelOpenOptions): Promise<Opened> {
    const states: ChannelState[] = [];
    const channel = await openGrpcChannel(options, (state) => {
        states.push(state);
    });

    opened.push(channel);

    function run(name: EchoName, extra: Partial<ChannelCallOptions> = {}): ChannelRun {
        const waiting: boolean[] = [];
        const ran = runOn((onReport) =>
            channel.call({
                contract: ECHO,
                method: echoMethod(name),
                includeDefaults: false,
                onWaiting: (state) => {
                    waiting.push(state);
                },
                ...extra,
                onReport,
            }),
        );

        return { ...ran, waiting };
    }

    return { channel, states, run };
}
