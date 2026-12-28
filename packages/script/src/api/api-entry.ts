/** A name of JavaScript a script has in scope beside `mandor`. */
export type StandardName =
    | 'console'
    | 'atob'
    | 'btoa'
    | 'URLSearchParams'
    | 'crypto'
    | 'URL'
    | 'TextEncoder'
    | 'TextDecoder'
    | 'setTimeout'
    | 'clearTimeout'
    | 'setInterval'
    | 'clearInterval'
    | 'queueMicrotask'
    | 'structuredClone';

/** A name the script has in scope when it starts: those of JavaScript and `mandor`. */
export type ScriptApiObject = StandardName | 'mandor';

/** What `mandor` may hold. Each event shows some of it. */
export type MandorMember =
    | 'variables'
    | 'test'
    | 'expect'
    | 'request'
    | 'response'
    | 'message'
    | 'socket'
    | 'sendRequest'
    | 'crypto';

/** One parameter of a function of the API, with the key of the text that explains it. */
export type ApiParameter = { name: string; docKey: string };

/** A name of the API with its shape, for the types of the editor and the page of docs. */
export type ApiEntry = {
    /**
     * The path the script writes: from `mandor` for what lives there (`request.headers.set`), from
     * the scope for a name of JavaScript (`console.log`).
     */
    name: string;
    /** Where the path starts: a name of JavaScript, or `mandor`. */
    scope: 'global' | 'mandor';
    /** What it hangs from: a name of JavaScript, or the member of `mandor`. */
    owner: StandardName | MandorMember;
    /** A TypeScript type: a call signature for a function, a type for a value. */
    signature: string;
    /** The key of the text that explains it. */
    docKey: string;
    /** The parameters of a function, in the order of its signature; none for a value. */
    parameters: readonly ApiParameter[];
    /** For a class, what it holds beside its constructor, as TypeScript declares it. */
    members?: string;
};

type Written = Pick<ApiEntry, 'scope' | 'owner' | 'name' | 'signature'> & {
    parameters: readonly string[];
};

function entryOf({ parameters, ...written }: Written): ApiEntry {
    const { name } = written;

    return {
        ...written,
        docKey: `script.api.${name}`,
        parameters: parameters.map((parameter) => ({
            name: parameter,
            docKey: `script.param.${name}.${parameter}`,
        })),
    };
}

/** A name under `mandor`. */
export function mandorEntry(
    owner: MandorMember,
    name: string,
    signature: string,
    parameters: readonly string[] = [],
): ApiEntry {
    return entryOf({ scope: 'mandor', owner, name, signature, parameters });
}

/** A name of JavaScript. */
export function globalEntry(
    owner: StandardName,
    name: string,
    signature: string,
    parameters: readonly string[] = [],
): ApiEntry {
    return entryOf({ scope: 'global', owner, name, signature, parameters });
}
