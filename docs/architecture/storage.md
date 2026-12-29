# Object storage

Files live outside the database, behind the `ObjectStorage` contract in `@sundae/libs/storage`. It names three operations — `put`, `get` and `remove` — and nothing else, so an app that stores a logo or an attachment never learns which service holds it.

Two drivers satisfy it:

- `createS3Storage` speaks plain S3, so the same code runs against the SeaweedFS container the development stack starts, a MinIO instance, AWS S3 or Cloudflare R2.
- `createFileStorage` keeps the objects in a directory instead. That is what the test suites and a host-run `mise run dev:pglite` use, and what a small single-node deployment can use to drop the storage service altogether.

`STORAGE_DRIVER` chooses between them. `FILE_STORAGE_DIRECTORY` configures the file driver. `S3_STORAGE_ENDPOINT`, `S3_STORAGE_REGION`, `S3_STORAGE_BUCKET`, `S3_STORAGE_ACCESS_KEY_ID` and `S3_STORAGE_SECRET_ACCESS_KEY` configure the S3 one and are required only when the driver is `s3`. Keep `S3_STORAGE_FORCE_PATH_STYLE` on for gateways, which address a bucket as a URL path, and off for AWS and R2, which address it as a subdomain.

As with the database, libs never reads those variables: `src/web/src/libs/Storage.ts` validates them through `Env` and hands the client to apps as `AppRuntime.storage`.

Because every driver is reached through the same three operations, a deployment moves between them by copying the bucket and changing `STORAGE_DRIVER` and the `S3_STORAGE_*` values. Nothing in an app package changes. [Choosing a backend](./choosing-a-backend.md) weighs the candidates.

## What a key looks like

Every object is filed under what owns it, outermost owner first:

```
org/<organizationId>/logo/<digest>.webp
org/<organizationId>/church/<churchId>/logo/<digest>.webp
org/<organizationId>/church/<churchId>/planner-media/<fileId>
```

`buildObjectKey` and `parseObjectKey` in `@sundae/libs/storage/keys` are the only way keys are written and read. That subpath carries no driver, so a browser bundle can import it; `@sundae/libs/storage` reaches for the filesystem and is server-only.

A bucket policy can grant a tenant access to `org/<id>/*` alone. The application uses the ownership chain to identify the tenant and the resource segment to choose the access rules. It refuses unknown ownership chains.

A logo’s file name is a digest of the contents. Saving the same picture twice reuses one object, a replacement never lands on the key the old one held, and the object can be cached indefinitely because it can never change.

## Who may read an object

Planner uses a fresh ID for every file version. The storage route sends `planner-media` reads to `servePlannerMedia`, which checks the ownership chain, session, current membership and permissions on every request. For plan readers, the exact version must be attached to the current service type, plan or order item. Position restrictions also require a pending or accepted request, current eligibility and a matching service time. Keeping the URL grants no extra access. Full reads and single byte ranges use private, no-store responses. The file and S3 drivers support streamed uploads and bounded reads.

For logos, `canReadObject` in `src/web/src/libs/StorageAccess.ts` answers in two halves.

The ownership chain comes first and is the same for every object: the reader must be a member of the organization the key names, and must be able to reach the church when the chain names one. That half needs no knowledge of what the object is.

The `resource` segment then decides the object itself, through the `resourceRules` map in the same file. `logo` returns `true` — a logo is shown to everyone who can reach the organization or church wearing it. Anything private adds its own rule and is handed the reader (`userId`, `organizationId` and `churchId`) along with the parsed key, so it can read a permission, a role grant or a row of its own. **A resource with no rule is refused**, so a new kind of object opts in rather than inheriting the most generous answer in the file.

## Reading an object back

`/api/storage/<key>` serves objects, and `imageSource` in `src/web/src/libs/StoragePaths.ts` turns a stored key into that path.

Reads go through the application rather than straight at the bucket, for two reasons. A self-hosted deployment keeps its storage off the public network. And a signed link would hand out access that outlives the session it came from, which is why `ObjectStorage` offers no way to mint one. A key that may not be read and a key that holds nothing both answer `404`, so the route never reveals what exists.

Keys are never accepted from a browser. The settings forms send the picture itself and the action builds the key from what it is saving, so an upload can only land inside its own prefix. An unchanged logo does arrive as the key it already has, so `storeLogo` in `src/web/src/libs/LogoStorage.ts` rebuilds that key from its file name and compares before trusting it.

The object a save replaces is dropped once the row no longer points at it, and a newly written one is dropped again if the save itself fails.

To store a file from an app package, follow [storing a private file](../contributing/adding-an-app.md#storing-a-private-file).
