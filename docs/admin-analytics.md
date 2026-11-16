# Administrative analytics semantics

Overview uses existing server-side aggregates and the selected rolling 7, 30, 90 or 180 day window. Comparisons use the immediately preceding window of equal length. UTC calendar buckets at the edges can represent partial days. Missing buckets mean no recorded events after a successful query, never a failed query. Query errors use the retry boundary instead of substituting zeroes.

- Pageviews and unique visitors count consented traffic only. Unique visitors are distinct visitor identifiers across the selected window; daily unique counts must not be added to obtain that total. No traffic means no consented events recorded, not proof of no visits.
- Lessons completed count learner–lesson progress records with passed status and a pass timestamp in the window. They do not count every successful run. Lesson difficulty and course cohorts in Learning remain all-time and retain minimum sample thresholds and their existing denominators.
- Low lesson pass rates measure incomplete progress among starters, not failed run rates or abandonment. Cohort completion is cumulative. Later recorded learning activity is not login retention.
- Tutor spend is an estimate from recorded usage, not an invoice. Average daily spend divides by the entire selected period, including days with no usage. Response cache hit rate divides cache-served answers by all answered questions. An empty denominator displays an em dash. Site and user allowances reset daily; period spend is not comparable to a daily budget.

## Additional engagement instrumentation

Active learners needs an agreed event definition (for example, distinct signed-in learners with a lesson start, submitted run, hint or first pass). Autosave timestamps alone cannot distinguish engagement from background saves. Do not label sign-ins as active learning.

Retry rates require deduplicated run-submission and verdict events, exercise revision and learner identifiers, a defined eligible-run denominator, and a policy for infrastructure failures. Attempt snapshots at first pass only describe successful learners with snapshots.

Drop-off requires an explicit observation window and eligible exercise starts, subsequent submissions and passes. An incomplete lesson is not evidence of abandonment. Repeated hint requests require per-hint events; the existing maximum hint index cannot describe request frequency. Any new capture must define retention, consent and minimum aggregate sample sizes before exposure.
