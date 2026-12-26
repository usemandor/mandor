/**
 * The connection parameters of a GraphQL connection are not a JSON object once the variables
 * are filled in. The message never carries the text: it holds what a secret resolved to.
 */
export class GraphqlConnectionParamsError extends Error {
    constructor() {
        super('The connection parameters are not a JSON object');
        this.name = 'GraphqlConnectionParamsError';
    }
}
