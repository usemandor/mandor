import type { ChannelOptions } from '@grpc/grpc-js';

import { DEFAULT_MAX_RECEIVE_BYTES, type GrpcConnection } from './grpc-connection.js';
import { GrpcUrlError } from './grpc-url-error.js';
import { LONGEST_TIMER_MS } from './longest-timer.js';
import type { GrpcAddress } from './parse-grpc-url.js';
import { proxyOf } from './proxy-of.js';

const PING_TIMEOUT_MS = 20_000;

/** Nothing retried, nothing taken from the environment, no connection shared behind our back. */
const FIXED: ChannelOptions = {
    'grpc.use_local_subchannel_pool': 1,
    'grpc.enable_retries': 0,
    'grpc.per_rpc_retry_buffer_size': 0,
    'grpc.enable_http_proxy': 0,
    'grpc.service_config_disable_resolution': 1,
    'grpc.enable_channelz': 0,
    // After half an hour idle the library would hang up on its own.
    'grpc.client_idle_timeout_ms': LONGEST_TIMER_MS,
    'grpc.max_send_message_length': -1,
};

/** What an `:authority` header can be made of: printable ASCII, no spaces. */
const AUTHORITY = /^[\x21-\x7e]+$/;

/** The host of `host:port`, which is what a certificate names. */
function nameOf(authority: string): string {
    return authority.replace(/:\d+$/, '').replace(/^\[(.*)\]$/, '$1');
}

function authorityOptions(authority: string | undefined): ChannelOptions {
    if (authority === undefined || authority === '') {
        return {};
    }

    // Anything else is refused by HTTP/2 from inside the library, where nobody would catch it.
    if (!AUTHORITY.test(authority)) {
        throw new GrpcUrlError('an authority is a host and port, in plain ASCII without spaces');
    }

    return {
        'grpc.default_authority': authority,
        'grpc.ssl_target_name_override': nameOf(authority),
    };
}

function keepaliveOptions(keepaliveMs: number | undefined): ChannelOptions {
    if (keepaliveMs === undefined || keepaliveMs <= 0) {
        return {};
    }

    return {
        'grpc.keepalive_time_ms': keepaliveMs,
        'grpc.keepalive_timeout_ms': PING_TIMEOUT_MS,
    };
}

/** What the channel dials, with which options, and through which proxy. */
export function channelOf(
    address: GrpcAddress,
    connection: GrpcConnection,
    userAgent: string | undefined,
): { target: string; options: ChannelOptions; proxy: string | undefined } {
    const server = `dns:${address.host}:${String(address.port)}`;
    const route = connection.proxy === undefined ? undefined : proxyOf(connection.proxy.url);
    const options: ChannelOptions = {
        ...FIXED,
        'grpc.max_receive_message_length': connection.maxReceiveBytes ?? DEFAULT_MAX_RECEIVE_BYTES,
        ...authorityOptions(connection.authority),
        ...keepaliveOptions(connection.keepaliveMs),
        ...(userAgent === undefined ? {} : { 'grpc.primary_user_agent': userAgent }),
    };

    if (route === undefined) {
        return { target: server, options, proxy: undefined };
    }

    return {
        target: route.target,
        proxy: route.address,
        options: {
            ...options,
            'grpc.http_connect_target': server,
            ...(route.credentials === undefined
                ? {}
                : { 'grpc.http_connect_creds': route.credentials }),
        },
    };
}
