import type { AuthConfig } from '../auth/auth-config.js';
import type { RequestScripts } from '../script/own-scripts.js';
import type { RequestBody } from './request-body.js';
import type { RequestExample } from './request-example.js';
import type { RequestLine } from './request-line.js';
import type { RequestSettingsOverrides } from './request-settings.js';

/**
 * One request of the collection of Sync. Unlike the message of Async, it carries its destination
 * inside: the URL is what gets sent, and it takes a template —`{{baseUrl}}/pedidos`— kept as
 * written, `{{var}}` resolving on the way out. Its body is one of a request of HTTP; the request
 * as it leaves (`HttpSend`) may carry a GraphQL operation instead.
 */
export type RequestItem<B = RequestBody> = {
    name: string;
    method: string;
    url: string;
    query: RequestLine[];
    headers: RequestLine[];
    /** The value of each `{name}` in the path of the url: single braces, `{{var}}` is a variable. */
    pathParams: RequestLine[];
    body: B;
    /** The JSON Schema the body promises, as text, copied whole from the document it came from. */
    bodySchema?: string | undefined;
    /** Whether the body may be left out, as its document said. Absent: a body sent is required. */
    bodyRequired?: boolean | undefined;
    /** The responses the document shows for this request, each with the schema of its answer. */
    examples: RequestExample<B>[];
    /**
     * The status codes whose common responses, of the collection and folders above, do not apply
     * to this request. Absent: every one applies.
     */
    notInheritedResponses?: string[] | undefined;
    /** What this request decided for its send; the rest follows the defaults of the app. */
    settings: RequestSettingsOverrides;
    /**
     * What this request is for, in markdown. Absent until somebody writes it, because empty is
     * not a text.
     */
    description?: string | undefined;
    /** The auth of this request. Absent inherits from its folders, and then from the workspace. */
    auth?: AuthConfig | undefined;
    /** The scripts of this request, one per event: written here or brought by an import, not yet approved. */
    scripts?: RequestScripts | undefined;
};

/** What every item that leaves over HTTP holds, whatever its kind: all but how it says what it sends. */
export type SendableBase = Omit<RequestItem, 'method' | 'body' | 'bodySchema' | 'bodyRequired'>;
