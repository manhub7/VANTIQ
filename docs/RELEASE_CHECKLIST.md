# VANTIQ â€” Release Checklist

Items marked **[USER AUTHORIZATION REQUIRED]** must NOT be executed automatically.

## Pre-Deployment Verification (Local checks run 2026-12-21)
- [x] `npm run typecheck` â€” PASS
- [x] `npm run typecheck:ui` â€” PASS
- [x] `npm run build:ui` â€” PASS (Vite production build completed without warnings)
- [x] `npm test` â€” PASS (81/81)
- [x] `forge lint` â€” PASS (`No issues found.`)
- [x] `npm audit` â€” PASS (0 vulnerabilities in the root dependency tree)
- [x] `npm --prefix static/main-custom-ui audit` â€” completed; reports 5 high-severity package findings (details below).
- [x] `npm --prefix static/main-custom-ui audit --omit=dev` â€” same 5 high findings; they are present in the production dependency tree.
- [ ] Resolve the Custom UI dependency findings or explicitly accept the residual risk before release. Do not use the reported forced downgrade without compatibility review.
- [ ] Initialize first Git commit and push to the public GitHub repository **[USER AUTHORIZATION REQUIRED]**.

### Custom UI dependency audit

The UI audit reports GHSA-c8x8-7fp4-3x9w / CVE-2026-104847 (high; XSS in ProseMirror paste handling when a user pastes attacker-provided HTML into an editor). Affected `prosemirror-view` versions are `<1.42.3`; upstream patched this in `1.42.3`. npm lists five affected package findings, including the direct bridge package:

- Direct: `@forge/bridge@7.5.1`, which brings in `@atlaskit/adf-schema@56.7.3`.
- Transitive path 1: `@atlaskit/adf-schema@56.7.3` â†’ `@atlaskit/editor-prosemirror@8.0.3` â†’ `prosemirror-view@1.41.5`.
- Transitive path 2: `@atlaskit/adf-schema@56.7.3` â†’ `@atlaskit/adf-schema-generator@4.0.4` â†’ `@atlaskit/editor-prosemirror@9.1.0` â†’ `prosemirror-view@1.41.9`.
- `@atlaskit/adf-schema`, `@atlaskit/adf-schema-generator`, both `@atlaskit/editor-prosemirror` copies, and both `prosemirror-view` copies are transitive dependencies. The installed ProseMirror versions are below the patched version.

The vulnerable chain is present in npm's production dependency graph (`--omit=dev` still reports it). The current Vite production JavaScript bundle had no ProseMirror, ADF-schema, or editor implementation markers, and the bridge runtime files had no ADF-schema imports (only a type declaration reference). This indicates the affected implementation is not included in the current bundle, but it does not clear the dependency audit finding or establish live deployment state.

No automatic fix was applied. npm's proposed `npm audit fix --force` fix downgrades direct `@forge/bridge` from `7.5.1` to `5.8.0` (a semver-major change), so it is not considered safe without a separate compatibility review. The currently published `@forge/bridge` remains `7.5.1`; the latest checked Atlaskit editor package still pins a vulnerable ProseMirror version. A targeted npm override to `prosemirror-view@>=1.42.3` is a possible mitigation to evaluate, but it would override Atlaskit's exact pins and has not been validated or applied.

## Deployment & Live Verification
- [ ] Live Jira, Confluence, and Rovo behavior remains unverified; local tests and builds are not evidence of live integration.
- [ ] Before deploying the Jira-required / Confluence-optional compatibility change, resolve the existing development Confluence installation. Atlassian's migration requirements prohibit an existing installation in a non-required product; Jira is the required product here. **[USER AUTHORIZATION REQUIRED: uninstall]**
- [ ] After that prerequisite is resolved, deploy the compatibility manifest to development with `forge deploy --non-interactive -e development` **[USER AUTHORIZATION REQUIRED]**. Existing Jira installations remain in place for this compatibility-only migration.
- [ ] Have a site admin connect the optional Confluence app through Atlassian Administration, then verify the Jira and Confluence integrations. This compatibility change adds no scopes; any separate scope changes require their own consent/upgrade.
- [ ] Verify Issue Intelligence panel in a real Jira issue (linked spec, ambiguous search, missing spec).
- [ ] Verify Delivery Radar project page in a real Scrum project (single/multiple boards and sprints, blocked/overdue metrics).
- [ ] Verify VANTIQ Assistant, Skill, and both read-only Actions in Rovo Chat.

## Hackathon Submission
- [ ] Generate Forge installation link and enable app sharing in Developer Console **[USER AUTHORIZATION REQUIRED]**.
- [ ] Record and upload YouTube demo (< 5 min) following [DEMO_SCRIPT.md](DEMO_SCRIPT.md).
- [ ] Complete Devpost submission using [HACKATHON_SUBMISSION.md](HACKATHON_SUBMISSION.md).
