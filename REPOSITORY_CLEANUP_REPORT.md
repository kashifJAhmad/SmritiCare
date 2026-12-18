# SmritiCare Repository Cleanup Report

## Pre-cleanup audit and plan

This plan was written before deleting, moving, or uninstalling any files. The working tree was clean on `main` at `ecd79443ac6776804a74ed3aa7cb6d477a616c56`. The production backend commit `8e4920949700e4f08968ef926c862194268ac6e2` is present locally and is an ancestor of the current branch. The initial GitHub lookup failed DNS; a later authorized read-only lookup succeeded and confirmed `origin/main` was exactly at this starting HEAD before any cleanup commit.

### Findings

- The repository has 396 tracked paths. No APK or AAB is tracked in the current index.
- The existing `.gitignore` already excludes local environment files, dependency folders, Expo/Gradle build output, APKs, and AABs. No ignore-rule change is planned unless later verification finds a real gap.
- The local checkout contains 68 APK copies with eight distinct SHA-256 hashes. The APK called `SmritiCare_Latest_Release.apk` is internally version 1.4, version code 5, not the newest app version.
- The release-signed 1.5.1/code 7 APKs inspected use the expected signing certificate fingerprint. Two separate debug-signed 1.5.1/code 7 variants use Android Debug signing and are not update-compatible with the release-signed application.
- The newest APK backup snapshot has a 34-entry SHA-256 manifest. Every listed file was found and matched its recorded size and digest. All 23 APKs in the two older backup folders have hashes represented by that verified snapshot. The newest snapshot and its manifest will remain untouched.
- The current Git index has no APKs or live environment file, but reachable Git history contains two previously tracked APKs and eight historical versions of `backend/.env`. A redacted check found credential-shaped database URLs and a non-placeholder JWT secret in those historical env revisions. Their values were not printed. The current ignored `backend/.env` exists and will be preserved. The old APK paths are `SmritiCare_Latest_Release.apk` and `release-artifacts/SmritiCare_Updated_Release.apk`.
- `react-native-fs` and `@react-native/new-app-screen` have no references in mobile source, Android configuration, or app configuration. `react-native-nitro-modules` is a peer dependency of the Nitro sound/SQLite packages and will be retained.
- Application images and icons will be preserved. The splash image has no tracked text reference, but is retained because it may be consumed by native/build tooling and is explicitly required by the release brief.
- Historical audit and release reports are not byte-identical duplicates (except four same-named Prisma skill instructions distributed under tool-specific directories); they will be retained because they are project history or tool integration files.

### Planned cleanup actions

1. Keep the known installed release, `SmritiCare_MedicalUpload_Fix_20261218.apk`, at its existing path and record its internal version, signature, and file digest.
2. Move one copy of each verified older release into `release-archive/v1.3`, `v1.4`, `v1.5`, and `v1.5.1`, preserving file bytes and documenting actual internal versions rather than trusting filenames.
3. Remove only exact-hash duplicate APK copies outside the newest verified backup snapshot. Remove the older backup directories only after confirming their files are present in that newer snapshot. Keep the backup manifest and every file it verifies unchanged.
4. Remove the two confirmed unused direct mobile dependencies using the local lockfile and offline npm mode. Do not upgrade other packages.
5. Preserve `node_modules`, `.expo`, all source, configuration, migrations, reports, and assets. Do not generate an APK, touch production, or modify the signing configuration.
6. Run TypeScript, Jest, backend, web, Android Gradle configuration/Kotlin checks, diff checks, and a final secret/artifact audit. Commit and push only after checks pass and remote access is available. Do not rewrite history or alter production credentials; document the historical exposure and require out-of-band credential rotation before any separately approved history remediation.

At the time this plan was first written, no cleanup action had been performed. The subsequent execution and verification results are recorded below. If any planned item is not confirmed by hash/path evidence, it will be retained and reported rather than deleted.

## Cleanup executed

- Archived five verified APKs without changing their bytes:
  - v1.3/code 4 → `release-archive/v1.3/SmritiCare_v1.3_Release.apk`
  - v1.4/code 5 → `release-archive/v1.4/SmritiCare_Latest_Release.apk` (the original filename was misleading)
  - v1.5/code 6 → `release-archive/v1.5/SmritiCare_Updated_Release.apk`
  - v1.5.1/code 7 → `release-archive/v1.5.1/SmritiCare_Updated_Release_v1.5.1.apk`
  - v1.5.1/code 7 → `release-archive/v1.5.1/SmritiCare_MedicalHelp_Signed_20261218.apk`
- Retained the known installed release at `release-artifacts/SmritiCare_MedicalUpload_Fix_20261218.apk`; its SHA-256 is `BC49014DA4692F55F74334A3AA76794D8D2960537BED11E0E8E482A2754ADD38`.
- Removed five duplicate APK files after comparing SHA-256 with a retained copy: the old release-build duplicate, the release-artifacts debug duplicate, and three generated Android build-output APKs. No final APK was generated.
- Removed the two older backup snapshots (23 APK files total) only after verifying every APK digest was included in the newer, verified backup snapshot. The newer 34-APK snapshot and `APK_BACKUP_SHA256.txt` remain unchanged.
- Removed only two confirmed unused direct mobile dependencies: `@react-native/new-app-screen` and `react-native-fs`. The package lock was updated with npm offline mode; no major upgrades were performed. Other dependencies were retained.
- Fixed two pre-existing React Hook lint errors with narrowly scoped dependency-array changes in the caregiver location dashboard and profile location queue effect. No feature behavior was intentionally changed.
- Updated the active installation guide to point to the known installed release. Corrected artifact links in the historical v1.3 release/signing reports to their archive locations. Historical reports otherwise remain intact.
- `.gitignore` required no changes: it already ignores environment files, node_modules, build output and APK/AAB files. `web/` source/configuration was not edited.

## Post-cleanup inventory

- Pre-cleanup APK count: 68 files, eight distinct SHA-256 variants, 6,341,991,640 bytes.
- Post-cleanup APK count: 40 files, the same eight verified variants, 3,624,729,152 bytes. The remaining copies are the preserved verified backup snapshot, five organized archive APKs, and the one known installed release.
- APK storage reduced by 2,717,262,488 bytes (about 2.53 GiB). These totals cover APK files only, not `node_modules`, source files, caches or the complete checkout.
- No `.aab` was found. No APK is tracked by the current Git index. All surviving and archived APKs remain ignored local artifacts.
- The package ID is `com.kashif00.SmritiCare`; the app Gradle configuration remains version `1.5.1` / code `7`. All archive moves were verified against the pre-move SHA-256. APK identity and signing results are recorded in `APK_VERSION_AUDIT_REPORT.md`.
- The existing signing keystore path is present, and inspected release APKs match the expected certificate. This cleanup did not extract the keystore certificate again, alter signing configuration, or generate a new APK.

## Verification

| Check | Result |
|---|---|
| Mobile `npx tsc --noEmit` | PASS |
| Mobile `npm test -- --runInBand` | PASS — 10 suites, 49 tests |
| Mobile `npm run lint` | PASS — 0 errors, 147 existing warnings |
| Backend `npm test` | PASS — includes Prisma client generation, TypeScript build and the full configured test sequence |
| Web `npm run typecheck` | PASS |
| Web `npm run build` | PASS — 2,226 modules bundled; generated files are ignored |
| Android `:app:compileDebugKotlin` | PASS — BUILD SUCCESSFUL; no APK task was run |
| `git diff --check` | PASS — no whitespace errors |
| Remote `origin/main` before cleanup commit | PASS — read-only lookup confirmed remote matched starting HEAD |
| Cleanup commit | PASS — `9d157c6781944b4943bb1edfc5f3924606659046` (`chore: organize release artifacts and clean repository`) |
| Push and remote verification | PASS — `origin/main` resolves to the pushed cleanup commit |

## Git history and remaining security issue

The current Git index contains no real `.env`, APK or AAB. A redacted historical-path/content scan did find previously committed `backend/.env` revisions with credential-shaped database URLs and a non-placeholder JWT secret. Secret values were not printed or copied. No history rewrite was performed. Treat those historical credentials as exposed and rotate them through the respective providers in a separate authorized security operation; do not assume removing the file from the current tree revokes them. This cleanup does not modify production credentials or infrastructure.

The historical secret exposure should be handled through a separately planned credential-rotation/history-remediation process. No force-push or history rewrite was attempted. The cleanup commit contains no APK, AAB, live `.env`, or credential-shaped value. The normal fast-forward push succeeded, and a read-only lookup confirmed `origin/main` at `9d157c6781944b4943bb1edfc5f3924606659046`.

## Remaining recommendations

1. Rotate any credentials that were present in historical env revisions through a separately approved process.
2. Arrange a remote connection and compare `origin/main` before publishing these cleanup changes.
3. Build the final hackathon APK only in the separate release task, after its version, signing and feature-verification requirements are approved.
