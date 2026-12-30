import { requestExampleSchema } from '@mandor/schema';

/**
 * What a shared response answers: the fields of an example without what it changes of its request.
 * None has a default, so a write sends only what changed.
 */
export const responseAnswerSchema = requestExampleSchema.pick({
    status: true,
    contentType: true,
    body: true,
    description: true,
    responseDescription: true,
    headers: true,
    cookies: true,
    schema: true,
});
