import type { SnippetTarget } from '@mandor/schema';

import { csharpCommandOf } from './csharp-command.js';
import { curlCommandOf } from './curl-command.js';
import type { CurlShell } from './curl-quote.js';
import { goCommandOf } from './go-command.js';
import { grpcurlSnippetOf } from './grpcurl-snippet.js';
import { javaCommandOf } from './java-command.js';
import { javascriptCommandOf } from './javascript-command.js';
import { phpCurlCommandOf } from './php-curl-command.js';
import { powershellCommandOf } from './powershell-command.js';
import { pythonCommandOf } from './python-command.js';
import type { SnippetRequest, SnippetSettings } from './snippet-request.js';

type Writer = (request: SnippetRequest, settings: SnippetSettings) => string;

/** Clients count whole seconds; a part of one is rounded up, so nothing gives up sooner. */
function secondsOf(milliseconds: number | undefined): number | undefined {
    return milliseconds === undefined ? undefined : Math.ceil(milliseconds / 1000);
}

function curlWriter(shell: CurlShell): Writer {
    return (request, settings) => curlCommandOf(request, shell, settings);
}

/** Curl counts the redirects it follows; a send that follows none tells it none. */
function phpCurlWriter(request: SnippetRequest, settings: SnippetSettings): string {
    const { followRedirects, maxRedirects, timeoutMs } = settings;

    return phpCurlCommandOf(request, {
        timeoutSeconds: secondsOf(timeoutMs),
        maxRedirects: followRedirects === false ? 0 : maxRedirects,
    });
}

/** Go's client is the one that takes a timeout and a certificate check without extra code. */
function goWriter(request: SnippetRequest, settings: SnippetSettings): string {
    return goCommandOf(request, {
        timeoutSeconds: secondsOf(settings.timeoutMs),
        insecureSkipVerify: settings.validateTls === false,
    });
}

const WRITER_OF_TARGET: Readonly<Record<SnippetTarget, Writer>> = {
    curl: curlWriter('bash'),
    'curl-cmd': curlWriter('cmd'),
    'js-fetch': (request) => javascriptCommandOf(request, 'fetch'),
    'node-axios': (request) => javascriptCommandOf(request, 'axios'),
    'python-requests': (request) => pythonCommandOf(request),
    'go-native': goWriter,
    'java-okhttp': (request) => javaCommandOf(request),
    'csharp-httpclient': (request) => csharpCommandOf(request),
    'php-curl': phpCurlWriter,
    'powershell-webrequest': (request) => powershellCommandOf(request),
    grpcurl: grpcurlSnippetOf,
};

/**
 * The code that sends a request, in one language. Every language is written here, each string
 * through the quoting of its language: a value of a collection someone else wrote never runs.
 * The caller redacts before: a secret that a writer already encoded would no longer match what
 * was meant to be hidden.
 * The settings are the ones the request kept of its own: what the app fills in by default stays
 * out of the code, as it stays out of the file of the request.
 */
export function snippetOf(
    request: SnippetRequest,
    target: SnippetTarget,
    settings: SnippetSettings,
): string {
    return WRITER_OF_TARGET[target](request, settings);
}
