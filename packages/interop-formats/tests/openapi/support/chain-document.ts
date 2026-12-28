const ANSWER = { '200': { description: 'ok' } };

/** A chain of invented models, each citing the next, and one operation that sends the first. */
export function chainDocument(models: number): string {
    const cite = (index: number) => ({ $ref: `#/components/schemas/Link${String(index)}` });
    const schemas = Array.from({ length: models }, (_, index): [string, unknown] => {
        const next = index + 1 < models ? { next: cite(index + 1) } : {};
        const properties = { name: { type: 'string' }, ...next };

        return [`Link${String(index)}`, { type: 'object', properties }];
    });
    const content = { 'application/json': { schema: cite(0) } };

    return JSON.stringify({
        openapi: '3.0.3',
        info: { title: 'Chain', version: '1' },
        paths: { '/a': { post: { requestBody: { content }, responses: ANSWER } } },
        components: { schemas: Object.fromEntries(schemas) },
    });
}
