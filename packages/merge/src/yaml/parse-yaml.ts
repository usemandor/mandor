import { type Document, isScalar, parseDocument, visit, type YAMLMap, YAMLParseError } from 'yaml';

/**
 * A YAML text as its document, with the keys of every map told apart in one pass. The parser's
 * own check compares each key with every key before it: a map of forty thousand keys, a few
 * hundred kilobytes that come down from an origin like any file, held main for half a minute. A
 * key met twice is the same error the parser gives, so whoever reads the errors sees no change.
 * What the parser only warns of stays out of the console, where nobody would read it.
 */
export function parseYaml(text: string): Document {
    const document = parseDocument(text, { logLevel: 'error', uniqueKeys: false });

    visit(document, {
        Map: (_key, map) => {
            document.errors.push(...duplicatesIn(map));
        },
    });

    return document;
}

/**
 * The keys a map holds twice, compared the way the parser compares them: two scalars of one
 * value are one key; a key that is itself a map or a list is only ever the same as itself.
 */
function duplicatesIn(map: YAMLMap): YAMLParseError[] {
    const seen = new Set<unknown>();
    const duplicates: YAMLParseError[] = [];

    for (const { key } of map.items) {
        // A key the parser read always says where it stands; one without a place was not read.
        if (!isScalar(key) || key.range === undefined || key.range === null) {
            continue;
        }

        if (seen.has(key.value)) {
            const [start] = key.range;

            duplicates.push(
                new YAMLParseError([start, start + 1], 'DUPLICATE_KEY', 'Map keys must be unique'),
            );
        }

        seen.add(key.value);
    }

    return duplicates;
}
