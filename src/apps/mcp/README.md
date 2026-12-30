# @sundae/app-mcp

The AI connector. It owns the permission to reach church data from an external
LLM tool, and the organization setting that lists what members have connected
and lets an administrator cut a connection off.

It deliberately contains no MCP protocol code. Tools belong to the apps that
own the data they read, declared with `defineMcpTool` from `@sundae/libs/mcp`;
the transport, token verification and server belong to the client that hosts
the endpoint.

| Export          | Holds                                                   |
| --------------- | ------------------------------------------------------- |
| `./definition`  | The app definition                                       |
| `./permissions` | `mcp.connector`, read to connect and write to revoke     |
| `./queries`     | Connected clients, over the OAuth tables `users` owns    |
| `./contracts`   | `ConnectedClient` and the revoke call a client lends in  |
| `./ui/web`      | The connected clients table                              |
| `./locales`     | The `Mcp` and `ConnectedClients` namespaces              |
