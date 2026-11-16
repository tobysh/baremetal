Start with `nested` as the best plan so far. Then compute the cost of `hash`, `merge`, and (only when `IndexRight`) `index`, each as an `int64`.
===
Compare candidates in the tie order (nested, hash, merge, index) and replace the best only when the new cost is strictly smaller (`<`, not `<=`). That alone implements the tie rule.
===
Merge adds `4*L` only if `!SortedLeft` and `4*R` only if `!SortedRight`. Choose the access path separately: `IndexLeft && 2+Selected < L`. Use `int64` everywhere, and test `L = R = 1_000_000` and `L = 0`.
