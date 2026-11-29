# Weekend repost pause (extension 1.2.35)

Saturday and Sunday are non-publishing days in America/New_York. Daily alarms,
retries, manual runs and remote commands all honor the same schedule. The server
denies new delivery reservations on weekends, including for installed extensions
that already participate in server reservations. Version 1.2.35 also checks
immediately before the final publish click if a Friday attempt crosses midnight.
This does not change manually authored posts outside NexaShare.

The daily reports still run. A weekend with no repost attempts is labeled
`Paused`, not an outage or a zero-percent failure. Observed failures and measured
success rates still use the existing rules, and report routing is unchanged.

## Verify without posting

- Run `node tests/weekend-repost.test.mjs` against fixtures. It uses fixed clocks
  and mocked Chrome and database behavior; no platform sign-ins or writes occur.
- Verify the Worker and private extension download are deployed before reporting
  production availability. Existing collectors need to load/reload version
  1.2.35 for the early skip and click-time guards.
- Do not use a live weekday manual run solely to test whether the guard works:
  a weekday run may repost content.

This release does not add AutoLike or count generated comments as reactions.
No AutoLike telemetry source was verified; a numerical AutoLike report would
misrepresent missing data as zero activity.
