# Bhutto Trivia • Correctness, replay and super admin

December 20, 2026 · [PRD](../../../PRD-DEC26.md) · [Product requirements](../../../REQUIREMENTS.md) · [Notification requirements](../../../REQUIREMENTSV2.MD)

The findings below describe the pre-change baseline. The implementation uses the existing production pipeline with an additive schema step. The release checks use isolated PostgreSQL databases, signed test sessions and browser fixtures.

## Implementation notes

- [Replay checks](../../../src/lib/replay.ts) and [submission](../../../src/lib/game-engine.ts) use the question row as a reservation. The transaction locks the destination league and round. Old rows remain protected by reading history directly, without rewriting past questions or scores. The unique keys apply to new submissions. Text matching uses case and whitespace normalization. Visual prompts also use the attachment URL. Independent paraphrases are outside exact matching.
- [Monk](../../../src/components/question/DraftReview.tsx) supports all four formats, including legacy written answers. The signed decision covers the image URL. The reviewer can flag uncertainty about unseen images. It does not analyze the image pixels.
- [Admin entry](../../../src/app/admin/page.tsx) and every admin handler check the current database role. [Dashboard](../../../src/app/admin/Dashboard.tsx) offers platform totals and league-specific 30-day activity. Open-round times use the last round update and exclude currently paused rounds. Set `ADMIN_STALL_HOURS` to change the 24-hour reporting threshold. It does not trigger automatic skips.
- [SMS reporting](../../../src/app/api/admin/notification-stats/route.ts) covers retained history. Round and game cleanup archives alerts, clears message bodies and removes them from the inbox and dispatch queue. Historical gaps and unknown suppression reasons remain visible. Deleting a league removes its records.
- [Deployment](../../../.github/workflows/deploy.yml) runs lint, type checking, database tests and browser tests. Run the idempotent [reservation SQL](../../../prisma/reserve-questions.sql) against an existing installation before Prisma schema synchronization. On a new empty database use the schema directly. To roll back the application, retain the additive columns and indexes and redeploy a compatible build without reverting the database.


## Scenario 8

**As an author, I want Monk to help me check whether my question and its answer are correct.** The same check applies when writing, brainstorming, opening a saved draft or replaying an eligible question. Inverted ordering is one test case.

| Format | What Monk checks | Example regression |
|---|---|---|
| Multiple choice | Is the marked option defensible and uniquely correct? | Two choices both satisfy the prompt. Explain the ambiguity. |
| Closest Guess | Does the target match the quantity, unit and reference date? | A distance in miles has a key in kilometres. Flag the mismatch. |
| Ordering | Do the items follow the requested direction, including valid ties? | An inverted list gets a suggested order. Keep the item identities intact. |
| Free text, including legacy questions | Do the key and acceptable variants answer the question? | Accept an equivalent spelling. Flag a different person. |

1. Validate required fields locally and on the server. Solve from the player-visible prompt before comparing with the key. If an image is essential and unavailable to the reviewer, report uncertainty.
2. Show agreement, a specific concern, or insufficient evidence. Keep difficulty, style and brainstorming separate from correctness. Never silently change a key. Let the author edit, accept a valid correction once, or keep the original.
3. On timeout, rate limit or provider failure, preserve the draft and offer Retry or Continue with my answer. Record unavailable separately from agreement. An unattended queue keeps the authored key. Existing grade disputes still use the flag and regrade flow.
4. Reuse a signed decision only for the same author and unchanged, unexpired content. Changes to wording, image, choices, units, order or key require fresh review before showing a verified result. Ignore late responses for older edits.

**Code recommendation.** Share the comparison and decision logic across `src/lib/draft-review-server.ts`, the composer and `src/lib/game-engine.ts`. The engine currently skips fallback review for replays. An original ID alone gives no assurance that the current draft was checked. Preserve the author's decision through save and submission and log one outcome per review attempt.

## Library replay

**As a player, I can reuse a question only in a league that has never played it.** Eligibility belongs to the destination league across all authors, games and seasons.

- Open the account menu → Question library → Played → Save to library to ask again. Saving does not consume eligibility. Keep the original reference, answer data, units, ordering information and permitted image attribution. Never restore a moderated image.
- At bat, show eligibility for the current league before selection. For a queue without a destination, defer the decision until the next turn. If blocked, show “Already played in this league” and offer another question. Retain the draft for other leagues.
- Example: Alice asks Q in League A. Neither Alice nor Bob can ask Q in A next season. Alice can ask Q once in B. A copy of B's replay remains ineligible in A and B.

**Proposed edge policy.** Reserve a question on submission to prevent two open rounds using it. Count it permanently once visible to an answerer, even after a flag, reversal or regrade. Release an abandoned reservation only if the question was never shown. Treat historical submitted questions with unknown exposure as used and report uncertain records for review.

| Current gap | Recommended change |
|---|---|
| The engine checks the creator's text. Draft queue validation can reject text played anywhere by that author. | Share eligibility logic across history, drafts, selection and submission. Derive the league from the round and check access to the source. Reject missing or unauthorized references without exposing another league's history. |
| The original ID is tracked but text matching alone misses edited copies. | Resolve the original root and also compare normalized prompt text across authors. Trim, collapse whitespace and fold case. Block a matching root even after edits. For generic image prompts include image identity in the text comparison. Treat unrelated paraphrases as candidates for human review. |
| A queue can become stale or two requests can race. | In one database transaction reserve unique league/root and league/prompt keys and create the question. Make same-round retries idempotent. Return 409 for a different conflicting submission. Skip ineligible queued drafts for this league only, try the next eligible draft, then return to manual asking without a penalty for the failed attempt. |

Implement in `src/app/questions/workshop/page.tsx`, `src/components/question/compose/`, `src/app/api/questions/{history,drafts}/`, `src/lib/game-engine.ts` and `prisma/schema.prisma`. Recheck after edits and at commit even if the library previously showed eligibility.

## Super admin

### Entry and login

**Before this change.** Sign in with Google or Apple. Open the account menu → Admin → Monitoring, or visit `/admin`. The [menu](../../../src/components/layout/NavBar.tsx) uses the session's super-admin flag. The [page](../../../src/app/admin/page.tsx) redirects signed-out visitors to `/` in the browser and shows Access Denied to signed-in non-admins. Commissioner status and test-player selection grant no platform access.

[NextAuth](../../../src/lib/auth.ts) reads `User.isSuperAdmin` into the JWT and session with a 30-second per-instance profile cache. All 17 current [admin handlers](../../../src/app/api/admin) call [requireSuperAdmin](../../../src/lib/admin-auth.ts), returning 401 without a session and 403 without the role. The proxy handles cookie size. It does not authorize the route.

**Recommended changes.** Check the server session and current database role before rendering the page and inside every admin handler. Keep the interactive tabs in a client component. Bypass cached role flags for privileged operations so revocation takes effect on the next request. Deny access if verification fails. Use the authenticated account for authorization and audit, regardless of any simulated player.

On session expiry clear loaded details and return to sign-in. On role loss clear data and show Access Denied. The overview currently swallows fetch errors and can remain on Loading. Give transient failures a Retry action. Never automatically retry a destructive action or SMS send.

### Dashboard review

Keep one dashboard. Preserve search, selected league, date range and filters when drilling into a record and returning. On phones make the selected tab visible and allow keyboard and touch access to detail sheets.

| Existing tab | What to inspect | Recommended update |
|---|---|---|
| Monitoring | Players, leagues, games, rounds, questions, completion and trends | Label sign-ins accurately. Add participation, stalled rounds and test-data filters. |
| Leagues | Membership, commissioner, latest game, rename and delete | Show paused status and pending action. Require a matching league name before deletion and show affected counts. |
| Players | Profile, memberships, notification preferences and play history | Separate last login from last play. Mask contact details by default. |
| Commissioners | Which leagues each commissioner runs | Group all memberships before deduplicating users. The overview currently selects distinct users first and can omit a second league. |
| Games | Progress and results | Show time since last action and whether a flag blocks advancement. |
| Rounds | Phase, participants and round link | Identify who must act, elapsed wait and pending votes. Exclude pauses from wait time. |
| Questions | Key, answers, accuracy, wagers and image moderation | Show replay origin, rating count and regrades. Fetch review status for the visible question IDs. The latest 200 logs can miss older questions. |
| Reviewer | Changes, errors, unavailable checks and decisions | Label this “Monk review”. Separate proposed, accepted, declined and later corrected keys by format. |
| Notifications | Message counts, recent activity and global SMS override | Add failures, unique recipients and suppression reasons. Confirm pause/restore and preserve league settings and in-app delivery. |
| Test | SMS template and recipient | Preview the actual message and masked destination. Require explicit send, rate-limit it and exclude tests from delivery metrics. |

Record actor, target, timestamp, action and outcome for privileged changes, including image removal, global settings and test sends. Omit message bodies, credentials and full phone numbers. Show success only after the server confirms it.

### Measurement

**Before this change.** The [overview](../../../src/app/api/admin/route.ts) counts accounts, all leagues, enabled leagues, average membership of enabled leagues, non-pending games and rounds, completed games, questions and sign-ins in 7/30 days. Completion is completed games divided by non-pending games. “Rounds Played” includes unfinished rounds. [Notification stats](../../../src/app/api/admin/notification-stats/route.ts) divide all retained rows with a click timestamp by successful SMS rows. This cannot measure unique recipients and cleanup can erase history.

**Target.** Display the reporting interval, timezone, filters, sample sizes and last refresh. Default to real leagues, excluding test leagues, simulated players and test sends. Keep lifetime totals separate from period counts. Show “No data” for zero denominators.

| Question | Definition |
|---|---|
| Who plays? | Distinct players asking, wagering or answering in 7/30 days. Show sign-ins separately. Count leagues with a graded round separately from enabled leagues. |
| Where does play stall? | Count open rounds by required next action and display median and 95th percentile wait by phase. Flag waits over a configurable threshold for inspection only. Show completed games divided by games started in the same cohort. |
| Does Monk help? | Group attempts by format and outcome. Show accepted proposals divided by decided proposals, unavailable attempts divided by all attempts, and subsequent upheld flags or key changes. Acceptance alone cannot establish correctness. |
| Is replay working? | Count successful replays, blocked submissions and queue skips by destination league. Deduplicate retries. Alert on any confirmed duplicate exposure. |
| Do messages reach players? | Count created, suppressed, failed, successfully sent and clicked sent messages by type. Divide distinct clicked sent message IDs by sent IDs in the same send cohort. Count distinct recipient IDs with a clicked sent link separately. A forwarded link or automated preview can register a click. |

Retain minimal reporting events or aggregates independently of round cleanup. Label historical gaps. For example, two sent texts to one recipient with both links opened yield two clicked messages, 100% click-through and one distinct recipient.

## Test and release plan

1. **Unit and database tests.** Extend draft-review, reviewer and auto-submit tests with every format, correct and incorrect keys, ambiguity, stale receipts, retries, invalid references, prior authors, new seasons, cross-league replay chains, canceled rounds and two concurrent submissions. Assert one committed use and no duplicate side effects.
2. **Browser tests.** Extend `e2e/ask.spec.ts` and `e2e/library.spec.ts` through actual submission in leagues A and B. Include a queue that becomes ineligible. Add `e2e/admin.spec.ts` for menu and direct entry, all ten tabs, search and back navigation, error recovery, and confirmation/cancel on mobile and desktop. Use fixtures for AI and SMS.
3. **Authorization and reporting tests.** Exercise every admin method with anonymous, player, commissioner, authorized and newly revoked sessions. Verify denied writes leave data unchanged. Seed a commissioner with two leagues, a question older than 200 logs, test activity, repeated clicks, failed sends, empty cohorts and cleaned-up rounds. Reconcile totals with the fixtures.
4. **Preview.** Run `npm run check` and `npm run build` against isolated test infrastructure. Rehearse additive schema changes and an idempotent history backfill on a disposable copy. Report existing collisions without deleting history or changing scores. Verify Apple and Google redirects, real role changes and read-only dashboard totals in Vercel preview. Keep outbound SMS stubbed.
5. **Production.** Ship server access checks first. Deploy compatible event and reservation writes before switching on enforcement. Compare decisions in observation mode, reconcile collisions and catch up writes before enabling constraints. Enable replay checks, Monk changes and dashboard reporting separately. Verify the deployed revision at `/api/version`, anonymous denial, authorized read access and aggregate reconciliation. Monitor unexpected denials, conflicts, review outages and send failures.
6. **Rollback.** Keep authorization in force. If replay enforcement misbehaves, pause replay and queued reuse while preserving drafts and reservations. Fall back to the authored key for Monk outages. Revert dashboard changes independently and retain additive history for reconciliation.
