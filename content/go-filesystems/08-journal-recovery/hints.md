Read the three states first: not committed (return nil, change nothing), committed and valid (replay), committed and invalid (return `ErrJournal`, change nothing).
===
Validate with one loop over all records, checking `0 <= Block < len(d.Home)`, before a second loop that writes. A bad record in the middle must not leave the earlier ones applied.
===
In the writing loop call `d.Write(r.Block, r.Value)` and `return` the error at once, leaving `d.Journal` untouched. Only after the loop finishes should you set `d.Journal` to an empty `Journal{}`. Test it by failing the second write, then recovering again with no fault, and by running recovery twice in a row.
