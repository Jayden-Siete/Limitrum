# Limitrum 0.2.0 release acceptance

The target version is 0.2.0. The previous public release and research archive remain reference points. Build locally before authorizing any publication.

## Reproduce the delivery

Use Node.js 24 LTS, pnpm 10.23.0, npm, zip and unzip on the build machine. Work from the exact source snapshot intended for delivery.

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm validate:runtime
pnpm validate:microsoft
pnpm validate:tenants
pnpm hosting:prepare
pnpm validate:distribution
```

Keep the tested ZIP, release.json and SHA256SUMS together. Save the test logs, dependency audit results and the workspace revision or source snapshot. Run `pnpm validate:packages <artifact-directory>` after a successful build to check package installation and generate the npm package inventory. The kit contains legal notices in its package archives. Use the same archives and checksums for any subsequent publication. Node.js and npm dependencies are external requirements.

The model profile fixtures verify request and response formats. Live provider requests require authorization for the account, model and spend. For a no-spend external validation, confirm billing and quota first, use the existing one-request procedures and record the provider, model, status and tool decision. Local Qwen and AgentMesh evidence covers only the configurations used. See [models and tenants](MODELS_AND_TENANTS.md).

## Windows and macOS acceptance

Use the exact ZIP produced by the release build. The kit is a Node.js CLI and local gateway, with no OS-native installer. Use a disposable OS account or temporary private folder. Record date, hardware architecture, OS build, Node/npm versions, SHA-256, exit statuses and any redacted screenshots. Use the platform's supported Node.js 24 LTS distribution. The GitHub workflow runs archive validation on each platform and provides a separate CI result.

| ID | Steps | Pass criteria |
| --- | --- | --- |
| HOST-01 | Verify the ZIP with PowerShell `Get-FileHash -Algorithm SHA256` on Windows or `shasum -a 256` on macOS. Extract to a path with spaces. Install with `npm ci --ignore-scripts`. | Actual ZIP checksum matches, install exits 0, native SQLite loads when running setup. |
| HOST-02 | Run setup and start in one terminal. In another, run `node examples/read-source.mjs`, a CLI fetch to an allowed source and a CLI fetch to a forbidden domain. | Allowed calls return real content. The forbidden call exits nonzero before the upstream call. The listener is on 127.0.0.1. |
| HOST-03 | Run `node limitrum.mjs report json`, open it in the bundled Labs on the platform's browser, filter by decision and verify the journal. Use the documented MCP client configuration to call `read_source`. | Report preserves decisions and can be closed. MCP starts with the absolute path and reads the approved source. Journal verifies. |
| HOST-04 | Stop the server with Ctrl+C, back up to a separate path, then restore into a fresh `LIMITRUM_HOME` set in the shell. Re-run verify and start. Exercise with a changed backup file in a separate copy. | Original workspace persists, restored journal and policy agree, credentials are regenerated, and the altered backup is rejected without creating a workspace. |
| HOST-05 | Back up an rc.1 test workspace using the new kit, restore and switch the local client. Stop both runtimes before rollback. Remove the MCP entry and extracted kit after moving any retained data out. | A migration and rollback can each be verified. The kit and local processes are removed, and retained backups remain accessible. |

Set environment variables in PowerShell with `$env:LIMITRUM_HOME = 'C:\path\new-state'` or on macOS with `export LIMITRUM_HOME=/path/to/new-state`. Use separate terminals with the same path and port. Test any architecture advertised for distribution. Keep account data, keys and SQLite contents out of shared evidence.

## Publication gates

Confirm the exact source snapshot, build hash, package inventory, audit results and platform checks before tagging a stable release. Publish GitHub, npm and Hosting only after separate authorization. Check installed npm versions and archive hashes against the tested package set. Verify the website manifest, ZIP and Labs route after Hosting delivery. Retain the previous public ZIP and the old workspace for rollback. Keep scientific DOIs, archived source and attribution intact.
