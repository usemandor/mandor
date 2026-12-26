import { createHash } from 'node:crypto';

/**
 * The identity of a service: the id its document gives it, or else its title, said the same
 * however it is spelled. A document changes its version and its text with every release, and an
 * identity of the text would bring each one in beside the last instead of updating it. What a
 * person edited since is for the fingerprint to notice.
 */
export function documentSourceId(id: string | undefined, title: string): string {
    if (id !== undefined && id !== '') {
        return id;
    }

    return createHash('sha256').update(title.trim().toLowerCase(), 'utf8').digest('hex');
}
