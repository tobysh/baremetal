Two threads, A and B, each add 1 to a shared counter that starts at 0. Each does it in two steps: first it reads the counter into its own copy, then it writes copy + 1. The input is one line per run: a string of `A` and `B` letters, each letter being that thread's next step (each appears exactly twice). Print the final counter for each line.

Several different inputs are tried.
