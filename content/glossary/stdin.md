---
related: stdout, file-descriptor, pipe, process, parser
---
Standard input, or stdin, is the stream a program reads its input from by default. When you type into a terminal program, your keystrokes arrive on stdin. When you run `cat notes.txt | sort`, the output of `cat` becomes the stdin of `sort`. The program reads the same way in both cases and doesn't need to know where the data came from.

## The three standard streams

Every Unix process starts with three open streams:

| Name | File descriptor | Used for |
|---|---|---|
| stdin | 0 | input |
| stdout | 1 | normal output |
| stderr | 2 | errors and diagnostics |

The shell connects them before your program starts. By default all three are the terminal, but redirection changes that: `prog < in.txt` reads stdin from a file, `cmd | prog` reads it from a pipe.

## Reading it

```c
char line[256];
while (fgets(line, sizeof line, stdin)) {   // NULL at end of input
    line[strcspn(line, "\n")] = '\0';        // strip the newline
    printf("got: %s\n", line);
}
```

```rust
use std::io::{self, BufRead};
for line in io::stdin().lock().lines() {
    let line = line?;
    println!("got: {line}");
}
```

```go
sc := bufio.NewScanner(os.Stdin)
for sc.Scan() {
    fmt.Println("got:", sc.Text())
}
```

## End of input

A program learns that input is over when a read returns *end of file* (EOF): `fgets` returns `NULL`, `read` returns 0, Go's `Scan` returns false. At a terminal you send EOF by pressing Ctrl+D at the start of a line. A program that only stops on EOF works the same whether its input is typed, piped or redirected from a file.

## Common mistakes

- **Using `scanf("%s")` or `gets`.** They don't limit the length and overflow the buffer. Use `fgets` with a size.
- **Forgetting the newline.** `fgets` keeps the `'\n'`; comparisons with `"yes"` then fail.
- **Mixing `scanf` and `fgets`.** `scanf("%d")` leaves the newline behind, so the next `fgets` reads an empty line.
- **Assuming input is well formed.** Check every conversion's return value.

## Where you'll meet it

The reading input lessons in the first steps course, every lesson that varies its stdin per test case, the shell and pipe lessons in C, and parsing exercises throughout.
