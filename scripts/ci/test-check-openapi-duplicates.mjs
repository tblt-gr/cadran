// Unit tests for the OpenAPI duplicate-component gate (ARC-011).
import assert from 'node:assert/strict';
import { findDuplicateComponents } from '../check-openapi-duplicates.mjs';

assert.deepEqual(
  findDuplicateComponents([
    { path: 'schemas/B.yaml', content: 'type: object  \r\nminimum: 1\r\n\r\n' },
    { path: 'schemas/A.yaml', content: 'type: object\nminimum: 1\n' },
    { path: 'schemas/C.yaml', content: 'type: string\n' },
  ]),
  [['schemas/A.yaml', 'schemas/B.yaml']],
);

assert.deepEqual(
  findDuplicateComponents([
    { path: 'schemas/A.yaml', content: 'type: object\n' },
    { path: 'schemas/B.yaml', content: 'type:  object\n' },
  ]),
  [],
);

console.log('check-openapi-duplicates tests passed');
