# Graph Report - Elaris Christmas  (2026-12-07)

## Corpus Check
- Corpus is ~10,748 words - fits in a single context window. You may not need a graph.

## Summary
- 173 nodes · 447 edges · 16 communities (14 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Verification & Decoder Core
- Notebook Shell & Local Progress
- Decision Cloud Graph
- Local Dev & Static Build
- Session & Case State API
- Client Bootstrap & Login View
- Login & Auth Backoff API
- Case Closure & Ticket API
- Package Scripts Config
- Server Crypto & Secrets
- Subphase Unlock API
- Vercel Deployment Config
- Logout & Cookie Helpers
- Account Hash CLI
- Operational Pending Checklist
- Repository Root Doc

## God Nodes (most connected - your core abstractions)
1. `renderDecoder()` - 18 edges
2. `renderNubes()` - 17 edges
3. `handler()` - 16 edges
4. `sendJson()` - 15 edges
5. `renderCuaderno()` - 15 edges
6. `handler()` - 14 edges
7. `getSession()` - 14 edges
8. `runConversion()` - 13 edges
9. `handler()` - 12 edges
10. `readServerData()` - 12 edges

## Surprising Connections (you probably didn't know these)
- `Boletin 118 Original PNG with EXIF` --conceptually_related_to--> `decodeMorse()`  [INFERRED]
  public/assets/evidencias/0.png → src/modules/decodificador/codec.js
- `handler()` --calls--> `appendSetCookie()`  [EXTRACTED]
  api/auth/login.js → server/lib.js
- `handler()` --calls--> `parseCookies()`  [EXTRACTED]
  api/auth/login.js → server/lib.js
- `handler()` --calls--> `readJsonBody()`  [EXTRACTED]
  api/auth/login.js → server/lib.js
- `handler()` --calls--> `readServerData()`  [EXTRACTED]
  api/auth/login.js → server/lib.js

## Import Cycles
- None detected.

## Communities (16 total, 2 thin omitted)

### Community 0 - "Verification & Decoder Core"
Cohesion: 0.13
Nodes (31): Boletin 118 Original PNG with EXIF, callHandler(), cookieHeader(), pilotoAcc, png0, staffAcc, syntheticHash, tmpDataDir (+23 more)

### Community 1 - "Notebook Shell & Local Progress"
Cohesion: 0.17
Nodes (25): defaultLocalState(), exportCompactBackup(), loadLocalProgress(), parseImportedBackup(), sanitizeState(), saveLocalProgress(), storageKey(), escapeHtml() (+17 more)

### Community 2 - "Decision Cloud Graph"
Cohesion: 0.22
Nodes (18): buildNodesFromCase(), escapeAttr(), escapeHtml(), getDefaultPosition(), QUICK_LABELS, renderNubes(), addEdge(), persist() (+10 more)

### Community 3 - "Local Dev & Static Build"
Cohesion: 0.18
Nodes (7): dist, root, createDevServer(), MIME, port, resolveSafe(), root

### Community 4 - "Session & Case State API"
Cohesion: 0.42
Nodes (8): handler(), handler(), handler(), buildCaseState(), getSession(), isStaff(), readServerData(), sendJson()

### Community 5 - "Client Bootstrap & Login View"
Cohesion: 0.42
Nodes (7): Terminal Akasha HTML Shell, apiJson(), appRoot, bootstrap(), mountLogin(), openNotebook(), renderAcceso()

### Community 6 - "Login & Auth Backoff API"
Cohesion: 0.46
Nodes (7): handler(), checkLoginBackoff(), clearLoginFailures(), getClientKey(), normalizeRole(), recordLoginFailure(), verifyScryptPassword()

### Community 7 - "Case Closure & Ticket API"
Cohesion: 0.57
Nodes (6): handler(), getClosureCooldownSeconds(), getUnlockedIds(), createTicketCode(), parseCookies(), verifyToken()

### Community 8 - "Package Scripts Config"
Cohesion: 0.25
Nodes (7): name, private, scripts, build, check, dev, type

### Community 9 - "Server Crypto & Secrets"
Cohesion: 0.29
Nodes (6): DATA_DIR, __dirname, getSecret(), hmacBase64Url(), isProd(), loginAttempts

### Community 10 - "Subphase Unlock API"
Cohesion: 0.60
Nodes (5): handler(), normalizeKey(), readJsonBody(), safeTextEqual(), signToken()

### Community 11 - "Vercel Deployment Config"
Cohesion: 0.33
Nodes (5): includeFiles, buildCommand, functions, api/**/*.js, outputDirectory

### Community 12 - "Logout & Cookie Helpers"
Cohesion: 0.83
Nodes (3): handler(), appendSetCookie(), serializeCookie()

### Community 13 - "Account Hash CLI"
Cohesion: 0.50
Nodes (3): hash, validRoles, hashScryptPassword()

## Knowledge Gaps
- **4 isolated node(s):** `Terminal Akasha HTML Shell`, `PENDING Operational Checklist`, `Akasha Repository Root`, `Boletin 118 Original PNG with EXIF`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 46 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `renderDecoder()` connect `Verification & Decoder Core` to `Notebook Shell & Local Progress`?**
  _High betweenness centrality (0.246) - this node is a cross-community bridge._
- **What connects `Terminal Akasha HTML Shell`, `PENDING Operational Checklist`, `Akasha Repository Root` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Verification & Decoder Core` be split into smaller, more focused modules?**
  _Cohesion score 0.12612612612612611 - nodes in this community are weakly interconnected._
- **Why does `renderNubes()` connect `Decision Cloud Graph` to `Notebook Shell & Local Progress`?**
  _High betweenness centrality (0.123) - this node is a cross-community bridge._
- **Why does `renderCuaderno()` connect `Notebook Shell & Local Progress` to `Verification & Decoder Core`, `Decision Cloud Graph`, `Client Bootstrap & Login View`?**
  _High betweenness centrality (0.106) - this node is a cross-community bridge._