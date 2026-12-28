import type { Environment } from '@mandor/schema';

/** A row reads as it is being typed; an emptied name is not written, and keeps the one it had. */
export function listedAs(stored: Environment, shown: Environment | undefined): Environment {
    return shown !== undefined && shown.name.trim() !== '' ? shown : stored;
}
