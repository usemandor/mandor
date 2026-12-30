import { Parser } from '@asyncapi/parser';

/** The two rules that hold a document against the schema of its version of the standard. */
const SPEC_RULES = ['asyncapi-document-resolved', 'asyncapi-document-unresolved'];

/** An inventory of nothing: what spectral asks of one, to keep compiled schemas under. */
function emptyInventory() {
    return { graph: null, referencedDocuments: {}, findAssociatedItemForPath: () => null };
}

/**
 * What the compiled schemas of each version are kept under. Held weakly: the validators hang from
 * the inventory, so they serve every parse until the collector takes them, and a process that
 * stopped reading documents keeps none of them.
 */
const keys = new Map<string, WeakRef<ReturnType<typeof emptyInventory>>>();

/** The minor version a document declares, `3.0` for `3.0.1`: one schema of the standard. */
function versionOf(data: unknown): string {
    const declared: unknown =
        typeof data === 'object' && data !== null ? Reflect.get(data, 'asyncapi') : undefined;

    return String(declared).split('.', 2).join('.');
}

/** Stands where spectral expects the inventory of a document, and holds none of one. */
function keyOf(version: string) {
    const known = keys.get(version)?.deref();

    if (known !== undefined) {
        return known;
    }

    const key = emptyInventory();

    keys.set(version, new WeakRef(key));

    return key;
}

/**
 * A parser that compiles the schema of the standard once per version. The schema function of
 * spectral keeps its compiled validators under the inventory of the document being read, a new
 * one for every parse, so each parse compiled the whole standard again. The two rules that hold
 * it are handed a key of the version instead, on copies of their steps: the library shares the
 * originals between all its parsers.
 */
export class SpecCompiledOnceParser extends Parser {
    constructor(...options: ConstructorParameters<typeof Parser>) {
        super(...options);

        const rules = SPEC_RULES.flatMap((name) => this.spectral.ruleset?.rules[name] ?? []);

        for (const rule of rules) {
            rule.then = rule.then.map((one) => {
                const check: typeof one.function = (input, settings, context) =>
                    one.function(input, settings, {
                        ...context,
                        documentInventory: keyOf(versionOf(context.document.data)),
                    });

                return { ...one, function: check };
            });
        }
    }
}
