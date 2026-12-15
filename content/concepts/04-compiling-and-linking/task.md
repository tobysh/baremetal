Act as a tiny linker. Each line is `def <name>` (an object file provides it) or `use <name>` (something calls it). Definitions may come after uses. For every used name with no definition, in order of its first use, print `undefined reference to <name>`. If there are none print `linked`. There are at most 50 lines and names are at most 31 characters.

Several different inputs are tried.
