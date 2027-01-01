# NexaShare - STATUS

Last updated: 2026-12-25 (extension 1.2.37 prepared: stable post identity, not released)

## Current state
- ✅ 2027-01-01 (Olivier: Campaign's dashboard display is "the norm for ALL dashboard of ALL our platform dashboards and summaries"): raised tiles, numbers that count up, dials next to percentages, bars that grow. Shared file ga-dash.js, copied unchanged from gershonconsulting/campaign docs/dashboard-standard. Display only, no figure changes. ❌ Not yet seen on the live site with real data.
- ✅ 2026-12-31 GET /api/weekly: read-only weekly figures for the board at dash.gershon.ai. Only the board's own signature opens it (public key at gershon-dash.pages.dev/.well-known/dash-jwks.json); no shared key exists. src/dash-auth.js, src/dash-weekly.js; tests/dash-weekly.test.mjs. No extension change.
- ✅ 2026-12-30 Registration notice always goes to report@, from nexashare@gershon.ai. Before: sent from nexashare.com (not verified in Resend); the Dec 10 registration was never announced. ❌ First real registration not seen yet.
- ✅ 2026-12-27 (Olivier's OK, PR #61): ended clients (src/ended-clients.js: users 2, 9, 8) cannot sign in and are not listed on the admin page or in the admin daily/weekly reports. No data deleted; remove the id to restore a client. Test fixtures must not use ids 2, 8, 9 as active users.
- ✅ 2026-12-26 weekly client e-mail no longer goes to ended clients Enzymicals (user 2) and PhiTech (user 9): `ENDED_CLIENT_USER_IDS` in src/weekly-report.js. Still in the admin report.
- ✅ 2026-12-26 Enzymicals (user 2), PhiTech (user 9) and Flying Secoya (user 8) are no longer clients (Olivier): daily report off, sources off, extension disconnected; flyingsecoya also off as a source of Gershon's own account. Accounts and history kept. Flying Secoya added to `ENDED_CLIENT_USER_IDS`.
- ❌ 2026-12-25 extension 1.2.37, PR waiting for Olivier's OK (merge = release + red update banner for every member): a post without an activity id was identified by the feed header plus its age, so it got a new id each day (Dec 14-25: 15 repeat reposts of 12 posts) and was never found again when Chrome returned text without spaces (85 of 85 failed). New key in src/repost-identity.js (three injected copies in sync-core.js, checked by tests/repost-identity.test.mjs), one card per post, 30-day limit applied, server refuses a text already reposted. After release: reload on each collection browser.
- ✅ 2026-12-25 `npm test` runs every test file (it type-checked folders that do not exist and always failed).
- ✅ 2026-12-10 extension 1.2.36: company data discovery anchors on the page LinkedIn redirects to (PhiTech: saved vanity `phitech-bioinformatics`, LinkedIn lands on `phitech-bio` -> was failing every run with "post-card layout was not recognized"). `discovery_failed` diagnostics now carry `discoveryFallbackReason` and a text-free `state.skeleton` (tags, 3 classes, layout attributes, urn/link shapes; never text, names, ids or query strings). Tests: company-discovery.
- ❌ 1.2.36 must be reloaded on each client automation browser (Tunahan, Markus, Thierry first).
- ❌ Data: team 9 source id 35 vanity should become `phitech-bio` (update in the client's NexaShare source list; DB edit was not done from the session).
- ✅ 2026-12-07 (Olivier: "Don't create report for week-ends"): no daily report for a Saturday or Sunday (ET). The Sunday and Monday 06:00 UTC fires send neither the client reports nor the admin digest (`dailyReportJobs` in src/worker.js). Weekly report unchanged. Tests: release-routing, worker-smoke.
- Production extension: 1.2.34 (live since 2026-11-18 12:46 UTC, release extension-v1.2.34). Worker + site deploy from `main` via `.github/workflows/deploy.yml`
  (push to main = D1 migrations + Worker deploy + extension GitHub release + release-notice e-mail).
- ✅ PR #50 (1.2.34) merged on Olivier's OK ("All 10"); deploy ran, nexashare.com/api/health = 1.2.34.
- ✅ PR #33 (comment knowledge base + YES/NO/EDIT approval e-mails) merged with main; migration
  0023 is additive (CREATE TABLE/INDEX IF NOT EXISTS only). No extension change, stays 1.2.34.

## Done
- ✅ German direct repost "Sofort / Jetzt / Direkt teilen" recognised; "Mit Kommentar teilen" never chosen
  (Markus Bernasconi, user 10: 0 confirmed / 34 failed ever before this fix).
- ✅ Source redirecting to linkedin.com/company/unavailable/ reported as `source_unavailable`
  (Tunahan Cakir, user 9, source phitechbio: 90 failures since 11-10 mislabelled "layout not recognized").
- ✅ Admin report shows readable labels for discovery reasons.
- ✅ All deploy.yml validation scripts pass locally (Node 22).
- Note: 5 files were normalized CRLF->LF by the API push (whitespace-only).

## Open
- ❌ 2026-12-02 branch ui/bigger-user-name, PR waiting for Olivier's OK: signed-in name in the header is now bigger/bold/dark (was 12px grey). CSS only.
- ❌ HOLD PR (2026-11-20): client report sanity gate — no 0% / ACTION NEEDED e-mail to clients when every cause is
  operator-side; internal alert to report@ instead. Needs Olivier's OK (changes what clients receive).
- ❌ Tunahan's phitechbio source needs replacing/removing (data change, not done).
- ❌ #33: end-to-end approval e-mail + YES/NO/EDIT flow not yet tested on production.
- ❌ German fix verified on fixtures only; watch Markus's first runs on 1.2.34.

## Deploy route
PR -> "Validate Worker and extension" check -> merge to main (Ariel) -> automatic deploy.
Details per night: HANDOFF.txt.
