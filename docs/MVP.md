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
