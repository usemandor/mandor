import { exampleKeys, type ResponseExample } from '@mandor/schema';

/** A response a request may get. */
export type PossibleResponse = {
    example: ResponseExample;
    /** The key it is known by among the examples of the request. */
    key: string;
};

/** Everything a request may get, in the order it writes them. */
export function possibleResponses(examples: readonly ResponseExample[]): PossibleResponse[] {
    const keys = exampleKeys(examples);

    return examples.map((example, index) => ({ example, key: keys[index] ?? '' }));
}
