/** What an object belongs to: the kind of thing, and which one of them. */
export type ObjectOwner = { type: string; id: string };

/** The parts an object key is built from, as `parseObjectKey` reads them back. */
export type ObjectKeyParts = {
  owners: ObjectOwner[];
  resource: string;
  name: string;
};

const segmentPattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/u;

/**
 * Decides whether one path segment may appear in an object key.
 *
 * A segment never starts with a dot and never contains one twice in a row, so
 * a key cannot climb out of its prefix once a driver turns it into a path.
 * @param segment - Candidate segment.
 * @returns Whether the segment is safe to use.
 */
export const isObjectKeySegment = (segment: string) =>
  segmentPattern.test(segment) && !segment.includes('..');

/**
 * Builds the key an object is stored under.
 *
 * Keys read as an ownership chain followed by what the object is:
 * `org/<id>/logo/<name>`, or `org/<id>/church/<id>/logo/<name>` for something
 * a church owns. The chain comes first so a bucket policy can grant a tenant
 * its own prefix and nothing else.
 * @param options - Key settings.
 * @param options.owners - Ownership chain, outermost first.
 * @param options.resource - What kind of object this is, such as `logo`.
 * @param options.name - File name within the resource.
 * @returns The key, with no leading slash.
 * @throws {Error} When the chain is empty or a segment is unsafe.
 */
export const buildObjectKey = (options: {
  owners: ObjectOwner[];
  resource: string;
  name: string;
}) => {
  const segments = [
    ...options.owners.flatMap((owner) => [owner.type, owner.id]),
    options.resource,
    options.name,
  ];

  if (options.owners.length === 0 || !segments.every(isObjectKeySegment)) {
    throw new Error('Unsafe object key');
  }

  return segments.join('/');
};

/**
 * Reads a key back into its parts, so a reader can authorize an object by what
 * owns it without knowing which app wrote it.
 * @param key - Key to read.
 * @returns The parts, or `undefined` when the key does not follow the convention.
 */
export const parseObjectKey = (key: string): ObjectKeyParts | undefined => {
  const segments = key.split('/');

  // An ownership chain is pairs of segments, and the resource and name follow it.
  if (segments.length < 4 || segments.length % 2 !== 0 || !segments.every(isObjectKeySegment)) {
    return undefined;
  }

  const resource = segments.at(-2);
  const name = segments.at(-1);
  if (resource === undefined || name === undefined) {
    return undefined;
  }

  const chain = segments.slice(0, -2);
  const owners: ObjectOwner[] = [];
  for (let index = 0; index < chain.length; index += 2) {
    const type = chain[index];
    const id = chain[index + 1];
    if (type === undefined || id === undefined) {
      return undefined;
    }
    owners.push({ type, id });
  }

  return { owners, resource, name };
};
