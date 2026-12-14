Simulate a round-robin scheduler. The input is the time slice, then the number of tasks (1 to 10), then how many time units each task needs (at least 1). Tasks are numbered from 1. Run them in order, each for at most one slice, skipping finished ones, until all are done. Each time a task finishes print `task <number> done at <time>`.

Several different inputs are tried.
