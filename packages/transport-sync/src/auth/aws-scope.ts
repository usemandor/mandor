/** Where and to whom a signature is addressed: the region and the service of the scope. */
export type AwsScope = { region: string; service: string };

/** The region a global endpoint, such as IAM's or S3's without one, signs for. */
const GLOBAL_REGION = 'us-east-1';

/** A region as AWS names them: `us-east-1`, `ap-southeast-2`, `us-gov-west-1`. */
const REGION = /^[a-z]{2}(-[a-z]+)+-\d+$/;

/** The names a host gives a service that the scope of its signature calls otherwise. */
const ALIASES = new Map([
    ['appsync-api', 'appsync'],
    ['bedrock-runtime', 'bedrock'],
    ['email', 'ses'],
    ['lambda-url', 'lambda'],
    ['s3-accelerate', 's3'],
    ['s3-accesspoint', 's3'],
    ['s3-control', 's3'],
]);

/** The services whose endpoints name a resource before the region and themselves after it. */
const AFTER_REGION = new Set(['aoss', 'es']);

/** The service a host names, given where its region is, `-1` when it has none. */
function namedBy(labels: readonly string[], at: number): string | undefined {
    const after = at === -1 ? '' : String(labels[at + 1]);

    if (AFTER_REGION.has(after)) {
        return after;
    }

    const before = (at === -1 ? labels.indexOf('amazonaws') : at) - 1;
    // `s3.dualstack` names the service one label further back.
    const label = labels[before - Number(labels[before] === 'dualstack')];

    if (label === undefined) {
        return undefined;
    }

    // S3 Express says the availability zone, or its control plane, in the label of the service.
    return label.startsWith('s3express-') ? 's3express' : (ALIASES.get(label) ?? label);
}

/**
 * The region and service of a signature. What the level wrote wins; what it left empty is read
 * from the host, as AWS names its endpoints: `<service>.<region>.amazonaws.com`, or
 * `<service>.amazonaws.com` for a global one. A host that is not AWS's names no service: the
 * host itself stands in, and the level has to write the right one.
 */
export function awsScopeOf(
    host: string,
    region: string | undefined,
    service: string | undefined,
): AwsScope {
    const labels = host.split('.');
    const at = labels.findIndex((label) => REGION.test(label));

    return {
        region: written(region) ?? labels[at] ?? GLOBAL_REGION,
        service: written(service) ?? namedBy(labels, at) ?? host,
    };
}

function written(text: string | undefined): string | undefined {
    return text === undefined || text === '' ? undefined : text;
}
