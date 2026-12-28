import type { ErrorCode } from '@mandor/ipc';
import type { HttpResponse, ResponseExample } from '@mandor/schema';

import { syncBridge } from '../../../app/sync-bridge.js';
import { addExample } from './add-example.js';
import { acceptedExample } from './compare/accept-received.js';

/**
 * Takes what came as what an inherited response expects, in a response of the request's own:
 * the level it comes from is never written. Main hides every secret first. Answers the code of
 * a refusal, or nothing once it is written.
 */
export async function acceptInherited(
    itemResource: string,
    inherited: ResponseExample,
    response: HttpResponse,
): Promise<ErrorCode | null> {
    const hidden = await syncBridge.request.hideSecrets(response);

    if (!hidden.ok) {
        return hidden.error.code;
    }

    const { code } = await addExample(itemResource, acceptedExample(inherited, hidden.value));

    return code;
}
