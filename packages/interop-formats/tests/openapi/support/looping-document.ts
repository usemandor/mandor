/** Invented models that cite one another all the way round, with operations that send them. */

function named(index: number, models: number): string {
    return `Model${String(index % models)}`;
}

function cite(index: number, models: number): Record<string, unknown> {
    return { $ref: `#/components/schemas/${named(index, models)}` };
}

function model(index: number, models: number): Record<string, unknown> {
    return {
        type: 'object',
        required: ['id', 'next'],
        properties: {
            id: { type: 'string' },
            total: { type: 'integer' },
            next: cite(index + 1, models),
            peer: cite(index + 7, models),
            items: { type: 'array', items: cite(index + 13, models) },
        },
    };
}

function operation(index: number, models: number): Record<string, unknown> {
    const content = { 'application/json': { schema: cite(index * 3, models) } };

    return {
        post: {
            operationId: `makeThing${String(index)}`,
            requestBody: { required: true, content },
            responses: { 200: { description: 'Made', content } },
        },
    };
}

export function loopingDocument(models: number, operations: number): string {
    const schemas = Array.from({ length: models }, (_, index): [string, unknown] => [
        named(index, models),
        model(index, models),
    ]);
    const paths = Array.from({ length: operations }, (_, index): [string, unknown] => [
        `/things${String(index)}`,
        operation(index, models),
    ]);

    return JSON.stringify({
        openapi: '3.0.3',
        info: { title: 'Invented', version: '1' },
        paths: Object.fromEntries(paths),
        components: { schemas: Object.fromEntries(schemas) },
    });
}
