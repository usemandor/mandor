import { originName } from '@mandor/shell';

import { flushResponseWrite } from './pending-response-write.js';
import { responseResource } from './response-resource.js';

/** Sends what is still being typed of a shared response, before something reads it off disk. */
export async function settleResponse(workspaceId: string, name: string): Promise<void> {
    await flushResponseWrite(responseResource(originName(), workspaceId, name));
}
