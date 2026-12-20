# Visual shapes

One visual at most, and only where it says in a few lines what prose would take a paragraph to say. Keep only the calls, files, props and boundaries that carry the point; strip the rest.

Reach for `diff` first: it shows what moves against a shape the reviewer already knows. Match the diff's shape to the topic.

State or control flow:

```diff
 on(save)
-  write content
+  if content is unchanged
+    return cached result
+  write new content
```

File layout:

```diff
 src/
 ├── commands/
-└── transport.ts
+└── transport/
+    ├── client.ts
+    └── stream.ts
```

Call tree:

```diff
 submitForm
   createSession
+    expandSkillMention
     launchAgent
```

Component tree:

```diff
 <SessionPage>
   <SessionToolbar>
+    <RunSkillButton />
```

Use a plain tree instead when the shape is new rather than changed — the same four forms without the markers, plus a path or a trailing comment where ownership matters:

```text
src/
├── commands/       # parses user actions
└── transport/      # sends API requests
```

A Mermaid sequence diagram earns its space for an exchange between three or more participants:

```mermaid
sequenceDiagram
    User->>UI: choose command
    UI->>Daemon: send expanded prompt
    Daemon-->>UI: stream result
```

Show real code only when the reviewer needs a copyable target shape, or when omitting the surroundings would hide ownership or order.
