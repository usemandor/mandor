import type { InteropServer } from '../ir/interop-document.js';
import type { PlacedRequest } from './requests-of-workspace.js';
import { serversOfHead } from './servers-of-head.js';
import { splitUrl } from './split-url.js';
import { tellableValueOf } from './templated-url.js';
import type { WorkspaceData } from './workspace-data.js';

/** The head a document hands its root servers to, when a request is written on it. */
const BASE_HEAD = '{{baseUrl}}';

export type RequestServers = {
    /** The servers of the document: those of the head its requests are mostly written on. */
    root: InteropServer[];
    /** The servers of one request, when they are not those of the document. */
    of: (request: PlacedRequest) => InteropServer[] | undefined;
};

/** What a document says of where each request is sent, from what each url carries before its path. */
export function requestServersOf(
    workspace: WorkspaceData,
    requests: readonly PlacedRequest[],
): RequestServers {
    const heads = requests.map(({ url }) => splitUrl(url).head);
    const main = mainHeadOf(heads, workspace);
    const serversFor = (head: string, levels: PlacedRequest['levels']) =>
        serversOfHead(head, {
            environments: workspace.environments,
            globals: workspace.globals,
            levels,
            filled: workspace.valuesWritten,
        });
    const first = requests[heads.indexOf(main ?? '')];
    const root = main === undefined ? [] : serversFor(main, first?.levels ?? []);

    return {
        root,
        of(request) {
            const { head } = splitUrl(request.url);

            if (head === '') {
                return undefined;
            }

            const own = serversFor(head, request.levels);

            if (JSON.stringify(own) === JSON.stringify(root)) {
                return undefined;
            }

            // A resolved document says values, so it keeps no name to read back.
            return head === main || workspace.valuesWritten === true
                ? own
                : keptAsWritten(head, own);
        },
    };
}

/** `{{baseUrl}}` whenever a request is written on it, else the head most of them share. */
function mainHeadOf(heads: readonly string[], workspace: WorkspaceData): string | undefined {
    const written = heads.filter((head) => head !== '');

    if (written.includes(BASE_HEAD) || written.length === 0) {
        const said = workspace.environments.some(
            ({ variables }) => (tellableValueOf('baseUrl', variables) ?? '') !== '',
        );

        return written.length > 0 || said ? BASE_HEAD : undefined;
    }

    const counts = new Map<string, number>();

    for (const head of written) {
        counts.set(head, (counts.get(head) ?? 0) + 1);
    }

    return [...counts].sort(([, left], [, right]) => right - left)[0]?.[0];
}

/** A head with variables keeps what it was written as, so a document read back says it again. */
function keptAsWritten(head: string, servers: InteropServer[]): InteropServer[] {
    if (!head.includes('{{')) {
        return servers;
    }

    return servers.map((server) => ({ ...server, extras: { 'x-mandor-url': head } }));
}
