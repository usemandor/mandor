import { exampleKeys, type RequestExample } from '@mandor/schema';

/** A response a request may get. */
export type PossibleResponse = {
    example: RequestExample;
    /** The key it is known by among the examples of the request. */
    key: string;
};

/** Everything a request may get, in the order it writes them. */
export function possibleResponses(examples: readonly RequestExample[]): PossibleResponse[] {
    const keys = exampleKeys(examples);

    return examples.map((example, index) => ({ example, key: keys[index] ?? '' }));
}
