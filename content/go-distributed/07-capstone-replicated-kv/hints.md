Check the commit boundary first, before touching the log: it must be at least `Applied` and at most `len(log)`. Remember that indices are counts, so the entries to run are `log[Applied:commit]`.
===
Decode every newly committed entry into a temporary `[]Command` first, rejecting an empty ID, an empty key or bad JSON. Only when all of them decode should you modify `Values`, `Seen` or `Applied`. If anything fails, the store must be exactly as it was.
===
Then loop over the decoded commands in order: if `Seen[c.ID]` is false, set `Values[c.Key] = c.Value` and `Seen[c.ID] = true`. Seen IDs and keys are separate maps, because two different requests may overwrite the same key. Finally set `Applied = commit`, even when some of the entries were duplicates.
