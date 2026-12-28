import { describe, expect, it } from 'vitest';

import { awsScopeOf } from '../../src/auth/aws-scope.js';

describe('the region and service of an AWS host', () => {
    it('keeps the region and service the level wrote', () => {
        expect(awsScopeOf('api.example.com', 'eu-west-3', 'execute-api')).toEqual({
            region: 'eu-west-3',
            service: 'execute-api',
        });
    });

    it('reads the service before the region of a regional host', () => {
        expect(awsScopeOf('abc.execute-api.ap-southeast-2.amazonaws.com', '', '')).toEqual({
            region: 'ap-southeast-2',
            service: 'execute-api',
        });
    });

    it('takes us-east-1 for a global host, its service before the domain', () => {
        expect(awsScopeOf('bucket.s3.amazonaws.com', undefined, undefined)).toEqual({
            region: 'us-east-1',
            service: 's3',
        });
    });

    it('lets a host that is not AWS stand in for the service it cannot name', () => {
        expect(awsScopeOf('localhost', undefined, undefined)).toEqual({
            region: 'us-east-1',
            service: 'localhost',
        });
    });
});

describe('the hosts AWS names another way', () => {
    it.each([
        ['abc.lambda-url.eu-west-1.on.aws', 'eu-west-1', 'lambda'],
        ['bedrock-runtime.us-west-2.amazonaws.com', 'us-west-2', 'bedrock'],
        ['abc.appsync-api.eu-west-1.amazonaws.com', 'eu-west-1', 'appsync'],
        ['email.eu-west-1.amazonaws.com', 'eu-west-1', 'ses'],
        ['s3.dualstack.eu-west-1.amazonaws.com', 'eu-west-1', 's3'],
        ['bucket.s3.dualstack.eu-west-1.amazonaws.com', 'eu-west-1', 's3'],
        ['bucket.s3.eu-west-1.amazonaws.com', 'eu-west-1', 's3'],
        ['bucket.s3-accelerate.amazonaws.com', 'us-east-1', 's3'],
        ['punto-123456789012.s3-accesspoint.eu-west-1.amazonaws.com', 'eu-west-1', 's3'],
        ['123456789012.s3-control.eu-west-1.amazonaws.com', 'eu-west-1', 's3'],
        ['abc123.us-east-2.aoss.amazonaws.com', 'us-east-2', 'aoss'],
        ['search-x.us-east-2.es.amazonaws.com', 'us-east-2', 'es'],
        [
            'bucket--use1-az4--x-s3.s3express-use1-az4.us-east-1.amazonaws.com',
            'us-east-1',
            's3express',
        ],
        ['s3express-control.us-east-1.amazonaws.com', 'us-east-1', 's3express'],
    ])('reads %s', (host, region, service) => {
        expect(awsScopeOf(host, undefined, undefined)).toEqual({ region, service });
    });
});
