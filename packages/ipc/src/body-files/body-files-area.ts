import type { Result } from '../result/result.js';
import type { BodyFilesCheckRequest } from './body-files-check.js';
import type { BodyFilesForgetRequest } from './body-files-forget.js';
import type { BodyFilesPickRequest, ChosenFile } from './body-files-pick.js';

/**
 * The files the person chooses for the file fields of a request, on their machine. The window
 * never sends or receives where a file is: it asks for one and gets an id and a name. Only Sync
 * serves it, so it sits beside its channels.
 */
export type BodyFilesArea = {
    pick: (input: BodyFilesPickRequest) => Promise<Result<{ files: ChosenFile[] }>>;
    forget: (input: BodyFilesForgetRequest) => Promise<Result<Record<string, never>>>;
    check: (
        input: BodyFilesCheckRequest,
    ) => Promise<Result<{ chosen: ChosenFile[]; absent: string[] }>>;
};
