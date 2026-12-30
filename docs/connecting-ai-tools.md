# Connecting AI tools

A member can connect their own AI tool — Claude, an editor assistant, anything that speaks [Model Context Protocol](https://modelcontextprotocol.io) — and read their church's data through it. The connector is a product app like any other, so a deployment decides whether to offer it, a church decides whether to run it, and a role decides what it reaches.

::: warning
Anything a tool reads leaves this deployment and reaches the model provider behind it. Church membership is personal data. Treat granting the connector as the decision that it is, and read [What a connected tool can reach](#what-a-connected-tool-can-reach) before switching it on.
:::

## Requirements

| | |
| --- | --- |
| HTTPS | `NEXT_PUBLIC_APP_URL` must be an `https://` URL, with no query and no fragment. Plain HTTP is accepted only on `localhost` and loopback addresses, for development. |
| Database | The OAuth provider owns its own tables. Run `mise run db:migrate` before the first boot after upgrading. |

The URL becomes the protected resource identifier that access tokens are bound to, so a plain-HTTP public URL fails the build with `MCP resource URL must use HTTPS` instead of starting and refusing tokens later.

## Turning it on

Three gates decide whether a tool reaches anything, and all of them have to pass.

### 1. Offer the app

```ts
// sundae.config.ts
apps: ['counter', 'mcp'],
```

Rebuild after changing it. A deployment that leaves `mcp` out answers `/api/mcp` with `404`, and no church sees the setting.

### 2. Enable it for the church

A church owner or admin switches **AI connector** on under **Churches**. A church that has it off reaches no tool at all, whatever its roles grant.

### 3. Grant the permission

The app declares one resource:

| Resource | Action | What it allows |
| --- | --- | --- |
| `mcp.connector` | `read` | Reach this church's data from a connected AI tool |
| `mcp.connector` | `write` | See what other members have connected, and cut a connection off |

Grant it in the role editor, for an organization role or a church role. Owners and admins hold it already, derived rather than stored.

A role that may read people in the browser still reaches nothing over MCP until `mcp.connector` read is granted too — connecting an outside model is always a separate, deliberate grant.

## Connecting a tool

Point the tool at:

```
https://<your-domain>/api/mcp
```

For opencode, that means a remote server entry in `opencode.json`:

```json
// opencode.json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "sundae": {
        "type": "remote",
        "url": "https://<your-domain>/api/mcp"
      }
    }
  }
}
```

Everything else is discovery. The endpoint answers an unauthenticated call with the [RFC 9728](https://datatracker.ietf.org/doc/html/rfc9728) challenge naming `https://<your-domain>/.well-known/oauth-protected-resource/api/mcp`, the tool follows it to this deployment's authorization server, and the member signs in and lands on the consent screen at `/consent`. It names the tool, the scopes it asked for, and what connecting means.

A connected tool holds no password. It holds an access token bound to this endpoint, which it refreshes on its own and which an administrator can revoke.

## What a connected tool can reach

Tools are declared by the apps that own the data, so the list grows with the deployment. Today:

| Tool | Needs | Returns |
| --- | --- | --- |
| `mcp.list_churches` | nothing beyond the connector grant | The churches this account may read, with the ID every other tool needs |
| `counter.read_value` | `counter.value` read | The saved count |
| `counter.increment_value` | `counter.value` write | The count after the increment |

Every call names a church and is decided again: the member's role is re-read, the church's apps are re-resolved, and a refusal comes back as a tool error, not data. Losing access to a church takes effect on the next call, not the next sign-in.

Reading and writing are separate tools over the same resource, so a role granted only `counter.value` read can ask for the count and be refused the increment.

## Revoking a connection

**Organization** lists every AI tool members have connected: the tool, the member, when it connected, and when it was last used. Revoking deletes the consent and both token families — the tool loses access on its next call and can't mint a new one.

Revoking needs `mcp.connector` write.

## Client compatibility

This deployment is deliberately strict, which rules out some clients.

- **Only the MCP 2026-07-28 protocol.** Older session-based clients are refused rather than served a second, weaker path.
- **Client ID Metadata Documents, not dynamic registration.** MCP deprecates DCR, so nothing here enables it and the registration endpoint is absent from discovery. A client that can only register dynamically cannot connect.

If you must support a DCR-only client, enable it explicitly in `src/web/src/libs/Auth.ts`:

```ts
mcp({
  // ...
  allowDynamicClientRegistration: true,
  allowUnauthenticatedClientRegistration: true,
})
```

::: danger
`allowUnauthenticatedClientRegistration` lets anyone on the internet register a client under a name and logo they choose. Read [Better Auth's notes on dynamic client registration](https://better-auth.com/docs/plugins/oauth-provider/clients#dynamic-client-registration) before enabling it.
:::

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| Build fails with `MCP resource URL must use HTTPS` | `NEXT_PUBLIC_APP_URL` is plain HTTP on a non-loopback host |
| `404` from `/api/mcp` | The deployment does not list `mcp` in `sundae.config.ts`, or was not rebuilt after adding it |
| `401` with a `WWW-Authenticate` header | Expected for an unauthenticated call — the tool should follow the challenge and authorize |
| `403` naming `insufficient_scope` | The token lacks `mcp:read`; the tool should re-authorize for it |
| A tool reports it may not reach a church | The church has the AI connector off, or the member's role lacks `mcp.connector` read there |
| A tool reports it may not act on a resource | The role lacks that resource, or lacks `write` on it for a tool that writes |

## Adding tools

Tools belong to the app that owns the data they read. See [MCP tools](/contributing/adding-an-app#mcp-tools) for the declaration, and [Architecture](/architecture#the-mcp-connector) for why the contract, the tools and the server live where they do.
