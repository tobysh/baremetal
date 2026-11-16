Validate the geometry before you index anything: `len(im.Used) == im.NBlocks` and `0 <= im.DataStart <= im.NBlocks`. If it fails, return a report with only `BadGeometry` set.
===
Make `counts := make([]int, NBlocks)`. Loop over every pointer in every inode: if it is below `DataStart` or at or above `NBlocks`, append it to `Invalid` (every occurrence); otherwise `counts[b]++`. Sort `Invalid` at the end.
===
Then loop `b` from `DataStart` to `NBlocks`. Orphan is `counts[b] == 0 && Used[b]`, Dangling is `counts[b] > 0 && !Used[b]`, Duplicate is `counts[b] > 1`. Going in ascending order gives you sorted, unique lists for free. Do not look at `Used` for blocks below `DataStart`.
