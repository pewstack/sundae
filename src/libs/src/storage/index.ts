// The drivers. Reading or writing a key needs a backend, and a backend reaches
// for the platform it runs on, so this entry is for server code only: the key
// convention itself is `@sundae/libs/storage/keys`, which a browser can load.
export { createFileStorage } from './FileStorage';
export type { ObjectStorage, SignedObjectStorage, StoredObject } from './ObjectStorage';
export { createS3Storage } from './S3Storage';
