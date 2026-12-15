---
related: stdin, file-descriptor, pipe, buffer, process
---
Standard output, or stdout, is the stream a program writes its normal results to. In a terminal it appears on screen; with redirection or a pipe it goes into a file or another program. `printf` in C, `println!` in Rust and `fmt.Println` in Go all write to stdout.

## Stdout versus stderr

Programs have two output streams for a reason:

- **stdout (file descriptor 1)** carries the program's actual results, the data other programs might consume.
- **stderr (file descriptor 2)** carries errors, warnings and progress messages meant for a human.

Keeping them apart means `prog > results.txt` saves the results while errors still appear on screen, and `prog | sort` sorts only the real output.

```c
printf("%d\n", total);                           // stdout
fprintf(stderr, "warning: skipped %d lines\n", n); // stderr
```

## Buffering

Writes to stdout don't go straight to the operating system. The C library collects them in a buffer and flushes it:

- when stdout is a terminal, at each newline (*line buffered*)
- when stdout is a file or pipe, only when the buffer is full (*fully buffered*, typically 4 KiB or more)
- on `fflush(stdout)` and on normal exit

stderr is unbuffered so errors appear immediately. This is why output can seem to vanish when a program crashes, and why the order of stdout and stderr lines in a combined log can look wrong.

## How lessons use it

Lessons in `stdout` mode compile your program, run it, and compare what it printed with the expected text, byte for byte. That means a missing newline, an extra space or a stray debug `printf` makes the test fail even when the numbers are right.

## Common mistakes

- **Missing the final newline.** Many checkers and shells expect output to end with `\n`.
- **Debug output on stdout.** Print diagnostics to stderr so they don't pollute results.
- **Forgetting to flush before a crash or `fork`.** Buffered output is lost on a crash and duplicated in both processes after `fork`.

## Where you'll meet it

The printing lessons in the first steps course, every stdout-mode lesson, buffering in the C shell and Linux lessons, and the OS course, where you build output from scratch by writing to the serial port.
