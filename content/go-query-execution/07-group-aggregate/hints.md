You need two things: a result slice in first-seen order, and a `map[Value]int` from a key to its position in that slice. Ranging over the map would give a random order, so never build the output from it.
===
Before looking a key up, normalise a NULL key: if `!Key.Valid`, set `Key.N = 0`. Otherwise two NULLs with different `N` fields become two groups.
===
For each row: `Rows++` always; only if `Value.Valid`, `Count++`, add `Value.N` to `Sum.N` and set `Sum.Valid = true`. A group that never sees a valid value keeps `Sum.Valid == false`, which is a NULL sum. Check the group from the lesson whose key is 2.
