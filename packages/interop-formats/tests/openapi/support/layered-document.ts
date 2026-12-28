/**
 * Invented models in layers, none of which cites itself: each has two fields of the model below,
 * so the ways down double with every layer. One operation sends the first and answers it.
 */

function cite(layer: number): Record<string, unknown> {
    return { $ref: `#/components/schemas/Layer${String(layer)}` };
}

function model(layer: number, layers: number, required: boolean): Record<string, unknown> {
    if (layer === layers - 1) {
        return { type: 'object', required: ['id'], properties: { id: { type: 'string' } } };
    }

    return {
        type: 'object',
        ...(required && { required: ['left', 'right'] }),
        properties: { left: cite(layer + 1), right: cite(layer + 1) },
    };
}

export function layeredDocument(layers: number, required = false): string {
    const schemas = Array.from({ length: layers }, (_, layer): [string, unknown] => [
        `Layer${String(layer)}`,
        model(layer, layers, required),
    ]);
    const content = { 'application/json': { schema: cite(0) } };

    return JSON.stringify({
        openapi: '3.0.3',
        info: { title: 'Layered', version: '1' },
        paths: {
            '/things': {
                post: {
                    operationId: 'makeThing',
                    requestBody: { required: true, content },
                    responses: { 200: { description: 'Made', content } },
                },
            },
        },
        components: { schemas: Object.fromEntries(schemas) },
    });
}
