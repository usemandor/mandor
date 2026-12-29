import { type Document, isMap, isScalar, isSeq, type Scalar } from 'yaml';

/** The `$ref` of each example of an item that calls that shared response. */
export function responseCallsIn(document: Document, name: string): Scalar[] {
    const examples: unknown = document.get('examples', true);

    if (!isSeq(examples)) {
        return [];
    }

    return examples.items.flatMap((entry) => {
        const ref: unknown = isMap(entry) ? entry.get('$ref', true) : undefined;

        return isScalar(ref) && ref.value === name ? [ref] : [];
    });
}
