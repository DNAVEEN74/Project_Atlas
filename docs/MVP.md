# PrepLeague MVP

The launch audience is SSC CGL candidates practising Quantitative Aptitude and Reasoning in English. The practice loop is browse, attempt, check, review and revisit. Keep the existing brand and equally usable mobile and desktop layouts.

## Release checks

| Area | What to verify |
| --- | --- |
| Question bank | Match each question to its source, keep uncertain content out of public queries and hold all imports for human approval. |
| Practice | Guest access, opt-in timing, immediate correctness only, intentional solution reveal, hints, limited AI, retries, notes, reports and keyboard navigation. |
| Study | Bookmarks, collections, mistake recovery and spaced revision stay private to each learner. |
| Sprints | Configurable filters and duration, optional penalty, free navigation, uninterrupted deadline, no early answers, consistent scoring and targeted retries. |
| Dashboard | Daily goals, activity, topic progress, accuracy, time, assistance and retries, daily problem, recommendations and shareable progress. |
| Account | Verification, recovery, skippable onboarding, export and deletion. |
| Operations | Separate reviewers and administrators, validated import, approval and archiving. No launch data is written by tests. |
| Quality | Unit and integration tests, type checking, lint, production build, mobile and desktop browser checks in a separate pass. |

## Boundaries

Leave the landing page and games intact. Defer PWA and offline support until after MVP. Additional subjects, other exams, Hindi, full mocks, inference, leagues, payments, subscriptions, Google sign-in, new themes, audit logs, audience statistics on questions and weekly reports are outside this release.

Use synthetic fixtures on a disposable MongoDB replica set. Never use the development URI for tests. Keep email, storage and generative AI providers isolated during automated checks. Do not deploy or publish question records as part of implementation.

## Handoff

This document supersedes the older launch scope in COMPLETION_NOTES.md. Use Node 22 and the lockfile in this directory's parent. Run commands from the repository root. The Next.js app uses the existing MongoDB transaction configuration, a private JWT_SECRET of at least 32 characters, and the existing Resend, Gemini and R2 settings. Fonts are bundled locally. Plausible stays disabled unless configured as described in the [README](../README.md) and accepted by the visitor.

### Review the content before import

For local development only, set `PREPLEAGUE_PREVIEW_LEGACY_LIVE=true` in `.env.local` to see existing live questions that still carry the older review flag. This requires an explicit clear image-review flag and no import key or archive field. It leaves the records pending review. Remove the setting to check the published catalog. Production ignores this switch.

1. Open [the offline viewer](../Jsons/review-assets/review.html) locally. Choose yearly files from [the verified folder](../Jsons/questions/verified/). The [manifest](../Jsons/questions/verified/manifest.json) contains counts and checksums.
2. Review prompts, diagrams, options and source markers. The six arrays contain 4,174 candidates matched to PDF answer markers across 147 papers scanned. This establishes what the key says. It does not establish that every keyed solution is mathematically correct. The separate quarantine holds 1,161 blocks and the duplicate report lists 304 exclusions. The legacy comparison found 65 mismatching keys, 72 option sets to review and 746 unresolved matches. Keep the old JSON separate.
3. Review the estimated classifications. There are 430 unclassified candidates. Supply a pattern before approval. The other 3,744 have topic-based hints. A written hint takes priority. The source keys do not provide worked solutions. Editors can supply them in drafts. Signed-in users can request an explanation after revealing the answer, subject to DAILY_AI_QUESTION_LIMIT, which defaults to three replies daily.
4. Keep all 8,922 generated local images with the review workspace. They are excluded from Git. On a fresh checkout, follow [the reproduction steps](../Jsons/questions/verified/README.md) with the original PDFs. A future deployment will need the approved images available to the media route on persistent storage.
5. After approval, an administrator can preview each reviewed yearly array in /admin/import. Preview does not write records. Explicit import creates private drafts. Reviewers can edit drafts in /admin/review. Administrators control publication and archiving. Neither the offline viewer nor the automated tests populate the application database.

### Verification

| Command | Coverage |
| --- | --- |
| npm test | Unit and route tests including permissions, session rules, hints, analytics and account controls |
| npm run test:integration | Temporary MongoDB replica set with synthetic users and questions. The first run requires the local MongoDB binary or permission to download it. |
| npm run typecheck | TypeScript across the application |
| npm run lint | Project-wide ESLint |
| npm run build -- --webpack | Optimized production build |

Run the type check and build sequentially. Next regenerates types during a build. Browser testing, external provider delivery checks, user content approval, live import and deployment remain separate steps. Before launch, verify guest-to-account transitions, mobile and desktop question layouts, sprint resume and timeout, the dashboard goal form, and an admin review cycle using a test environment.
