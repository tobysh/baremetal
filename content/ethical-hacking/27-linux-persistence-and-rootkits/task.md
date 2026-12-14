Each line is `B <location> <command>` (baseline) or `C <location> <command>` (current); locations and commands contain no spaces, and each list has each location at most once, at most 50 lines in total. First, in current order, print `added <location>` or `changed <location>`. Then, in baseline order, print `removed <location>`. If nothing differs print `no changes`.

Several inputs are tried.
