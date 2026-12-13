# Phase 4: Node library and configuration

**Goal:** every one of the 41 node types can be added to a workflow and fully configured on a
phone, with problems shown next to the field that has them, and with API keys kept on the server.

## Delivered

### One node registry, used by the server and the app

- `packages/engine` (Python package `flowmobile-engine`) is the single source of truth for node
  types: name, category, inputs/outputs, parameters (kind, required, default, limits, pattern,
  options, show-if rules, nested fields), credential slots, default timeout and retries.
- 41 node types in 6 categories (`engine/nodes/catalog/`). 15 credential types
  (`engine/credentials.py`).
- The registry checks itself at import: unique keys, show-if rules that point at real fields,
  select defaults that are real options, credential slots that name real types.
- `GET /api/node-types` serves it (signed-in users, ETag, 5-minute private cache).
- The app bundles a generated copy (`apps/web/lib/generated/registry.json`, 12 KB gzip) so the
  library and settings work offline. CI fails if it differs from
  `python -m engine.export`. When online, the app refreshes it from the server and caches it,
  but only for the same app build.
- Validation is written twice, once per language (`engine/nodes/validate.py`,
  `apps/web/lib/nodes/validate.ts`), and **both run the same 17 shared cases**
  (`packages/engine/tests/fixtures/param_cases.json`) in pytest and vitest, so the editor and the
  server report the same message for the same input. Phase 5 adds the server-side check on save and
  run.

### Node settings page

- Opens from **Settings** in the selection bar, **Open settings** in the long-press / right-click
  menu, a double-click on desktop, or `Enter` on a selected node.
- Full screen on phones; a 480 px side panel on desktop so the canvas stays visible.
- Every field is generated from the parameter schema: text, multi-line text, code, number,
  whole number, on/off switch, single choice, multiple choice chips, JSON (keeps the last valid
  value while you type), list, name/value pairs, and repeatable groups (conditions, cases,
  validation rules, categories). Fields appear and disappear with show-if rules, e.g. choosing
  **Bearer token** authentication asks for a bearer-token credential.
- Errors are shown inline under the field ("Required", "Must be at least 1", the pattern's own
  message, …), the field is marked `aria-invalid`, the header shows **N to fix** or **Ready**, and
  the node on the canvas shows a red count badge.
- Text fields accept `{{ expressions }}`; a value containing `{{` skips format checks because it is
  only known at run time.
- **Node settings** tab: name (unique, the node keeps its last valid name while you type), disabled,
  what to do on failure (stop, continue, or use the error output where the node has one), retry
  attempts and delay, timeout, and notes.
- Android back (and browser back, and `Escape`) closes the page and stays in the editor.
- Changes apply as you type and are autosaved with the workflow. One undo step reverts a whole
  settings session.
- Viewers and runners can open settings read-only.

### Credentials

- Encrypted at rest with AES-256-GCM envelope encryption: each credential has its own random data
  key, wrapped by `CREDENTIALS_MASTER_KEY`. The workspace and credential ids are bound in as
  associated data, so a ciphertext copied to another row or workspace does not decrypt.
- **Write-only.** The API returns names, types and non-secret fields, plus which secrets are set.
  Secrets are never returned, logged, or written to the audit log. Leaving a secret empty when
  editing keeps the stored value.
- Each type validates its own fields on the server (required, ports, choices, formats such as a
  Telegram bot token).
- **Credentials** screen: add, edit and delete (editors and owners; viewers get 403 from the API).
  Create, update and delete are audit-logged with the type only.
- **Credential picker** in node settings lists saved credentials of the right type, and **New**
  adds one without leaving the node. Workflows store only the credential id.
- Google sign-in (OAuth) is listed but cannot be created yet; it arrives in Phase 10 and the
  picker says so. Google Sheets also accepts a service account today. **Gmail only works with
  Google sign-in, so a Gmail node keeps 1 open item ("Choose a credential") until Phase 10.** All
  its other settings can be filled in now.

### Library

- The node drawer and the **Node Library** screen read the registry: search, categories, and for
  each node what it connects to, its settings, which credentials it needs and from which phase it
  runs.

## Key files

| Path | What |
| --- | --- |
| `packages/engine/engine/nodes/` | `spec.py` (models), `catalog/` (41 nodes), `registry.py`, `validate.py` |
| `packages/engine/engine/credentials.py` | Credential types and their fields |
| `apps/api/app/core/crypto.py` | Envelope encryption |
| `apps/api/app/routers/credentials.py`, `services/credentials.py` | `/api/node-types`, `/api/credentials` |
| `apps/web/lib/nodes/` | Registry store, TypeScript types, validator |
| `apps/web/components/node-config/` | `NodeConfigPanel`, `ParamField`, `CredentialPicker` |
| `apps/web/components/credentials/CredentialForm.tsx` | Add / edit form used by the screen and the picker |

## Configuration

`CREDENTIALS_MASTER_KEY` must be 32 random bytes, base64 (`openssl rand -base64 32`). Production
refuses to start without it. Development and tests use a fixed, insecure key and log a warning.
Losing or changing the key makes saved credentials unreadable (key rotation is Phase 12).

## Tests

- Engine: 102 tests (all 41 nodes have well-formed defaults and can be fully configured, show-if
  references resolve, no parameter looks like a secret, shared validation cases).
- API: 42 tests, including: secrets never returned; associated-data binding; audit entries without
  secrets; per-type validation; editing keeps secrets; type filter; workspace isolation; viewer
  403; delete.
- Web unit: 39 tests (the shared validation cases, registry, navigation, workflow, sync).
- End-to-end on Pixel 7 and 1440×900, 45 pass (1 phone-only test skipped on desktop):
  - **Every node type, through the real UI**: add it from the drawer, open settings, check that it
    shows exactly the problems its schema predicts, fill each required field and pick a saved
    credential, check **Ready** and the canvas badge, then check the server copy. All 41 reach
    Ready except Gmail, as described above.
  - Inline errors, auth method switching the credential slot, adding a credential from the picker
    (the secret never appears in the page), renaming, Android back, one-step undo, double-click
    and long-press opening.
  - Credentials screen: invalid token rejected, add, edit without the secret shown, delete.

## Performance (headless Chromium, Pixel 7 emulation)

- The settings page opens in about 55 ms for the AI Agent node (the largest form).
- Editor route JavaScript: about 280 KB gzip, including the 12 KB bundled registry.

## Not in this phase

- Server-side validation on save and run, JSON Schema and generated types (Phase 5).
- Running nodes (Phase 6 onwards). Testing a credential against the real service arrives with the
  node that uses it (Phase 8 for AI providers, Phase 10 for external APIs).
- Google sign-in (Phase 10). Master key rotation (Phase 12).
