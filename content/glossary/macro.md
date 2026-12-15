---
related: compiler, symbol, struct, trait, undefined-behaviour
---
A macro is code that generates other code before the main compilation happens. In C, macros are simple text substitutions performed by the preprocessor. Rust's macros are far more structured: they work on syntax trees and are checked by the compiler. Assemblers have macros too, for repeating instruction patterns.

## C preprocessor macros

```c
#define BUF_SIZE 256                      // object-like: a named constant
#define MAX(a, b) ((a) > (b) ? (a) : (b)) // function-like

char buf[BUF_SIZE];
int m = MAX(x, 10);
```

The preprocessor replaces each use with the text of the definition before the compiler sees it. `gcc -E file.c` shows the expanded result.

## Why all the parentheses

Because substitution is textual, operator precedence can go wrong:

```c
#define SQUARE(x) x * x
SQUARE(1 + 2)        // becomes 1 + 2 * 1 + 2 = 5, not 9
#define SQUARE(x) ((x) * (x))   // fixed
```

Parenthesise every parameter and the whole body. Even then, arguments are evaluated as many times as they appear: `MAX(i++, j)` may increment `i` twice. A `static inline` function avoids these traps and is just as fast, so prefer it unless you need what only a macro can do.

## What only macros can do in C

- conditional compilation: `#ifdef DEBUG`, `#if defined(__linux__)`
- stringising and pasting: `#x` turns an argument into a string, `a##b` glues tokens together
- include guards: `#ifndef FOO_H` / `#define FOO_H` / `#endif`
- capturing the call site: `__FILE__` and `__LINE__` in assertion and logging macros

The hidden tests in these lessons use a `CHECK` macro for exactly that last reason: it reports the line and expression that failed.

## Rust macros

Rust's `println!`, `vec!` and `assert_eq!` are macros, marked by the `!`. *Declarative* macros (`macro_rules!`) match patterns of syntax; *procedural* macros run Rust code at compile time and power `#[derive(Debug)]`. They are hygienic: names inside a macro don't clash with names at the call site.

## Common mistakes

- **A trailing semicolon in a definition.** `#define N 10;` turns `int a[N];` into `int a[10;];`.
- **Multi-statement macros without `do { ... } while (0)`.** Otherwise an `if` without braces runs only the first statement.
- **Side effects in arguments.** Never pass `i++` to a macro.

## Where you'll meet it

The macros lesson in C practice, the `CHECK` macro in every C test harness, `#[derive]` and `macro_rules!` in Rust, and assembler macros in the assembly courses.
