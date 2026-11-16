For `n` writes there are `n + 1` cuts. Cut `k` means "the first `k` writes happened", so cut 0 is the untouched initial state and cut `n` has everything applied.
===
Copy the bitmap with `append([]bool(nil), initial.Used...)` and replay on the copy. Loop `k` from 0 to `len(writes)`: first test the current state, and only then, if `k < len(writes)`, apply write `k`.
===
The state is unsafe when `Ptr >= 0` and `!Used[Ptr]`. A `bit` write sets `Used[w.Block] = (w.Value == 1)`; a `ptr` write sets `Ptr = w.Value`. Collect the unsafe `k` values in a slice that starts as `[]int{}` so that "no unsafe cuts" is an empty list, not nil.
