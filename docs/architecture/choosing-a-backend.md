# Choosing a storage backend

The [`ObjectStorage` contract](./storage.md) is the smallest useful subset of the S3 API, so this choice belongs to a deployment rather than to the code. Prices are list prices checked in December 2026 and move; treat the ranking, not the figures, as the finding.

| | Where it runs | Storage | Egress | What it costs you besides money |
| --- | --- | --- | --- | --- |
| **SeaweedFS** | A container beside the app | Your disk | Your bandwidth | One more process to run, back up and upgrade. Small binary, no JVM, S3 gateway built in. |
| **MinIO** | A container beside the app | Your disk | Your bandwidth | Same, with a larger operational surface and a console. AGPL, like Sundae. |
| **Cloudflare R2** | Cloudflare | $0.015/GB-month, rising to $0.0185 in 2027 | **Free** | An account and a second vendor. No versioning, Object Lock or object tags. |
| **AWS S3** | AWS | $0.023/GB-month | $0.09/GB after the first 100 GB a month | An account and a second vendor. Versioning, Object Lock, replication, IAM. |
| **`file` driver** | The app's own filesystem | Your disk | Your bandwidth | Nothing to run, but one machine only: two web containers would not see each other's uploads. |

**Use SeaweedFS for the bundled stack and R2 for a hosted one.** Sundae is self-hosted first, so the reference deployment should ask for no cloud account at all. SeaweedFS over MinIO because the stack already needs PostgreSQL and a web container, and the third process should be the small one.

For a hosted deployment, R2's free egress decides it. Churches serve the same logos, charts and attachments to the same congregation week after week, so reads dwarf writes. At 1 TB stored and 5 TB served a month, R2 costs roughly $15 against S3's roughly $473, almost all of it transfer. S3 earns its price where versioning, Object Lock or existing AWS infrastructure matter, none of which Sundae asks for.

The `file` driver is the floor: it exists so the tests, a host-run build and a single-machine deployment need no storage service, and it stops being viable once the app runs on more than one machine.

Pointing a deployment at an external service is covered under [bring your own services](/self-hosting#bring-your-own-services).
