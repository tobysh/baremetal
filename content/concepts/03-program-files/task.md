The first line is the file length. Each following line is a section: `name offset size`. A section is `ok` if it ends at or before the end of the file, otherwise `truncated`. Print `<name>: <result>` for each. Offsets and sizes can be close to 4 billion, so add them in a type wide enough.

Several different inputs are tried.
