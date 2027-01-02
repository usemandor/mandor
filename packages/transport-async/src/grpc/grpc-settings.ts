/** What only a gRPC connection is opened with; the calls take their own from here. */
export type GrpcDialSettings = {
    /** Goes as `:authority` and is the name the certificate is checked against. */
    authority?: string | undefined;
    /** How long each call may take. Absent: as long as it lasts. */
    deadlineMs?: number | undefined;
    /** Whether a response writes the fields that hold their default. */
    includeDefaults?: boolean | undefined;
    keepaliveMs?: number | undefined;
};
