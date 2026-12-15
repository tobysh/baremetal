---
related: stack, stack-frame, linked-list, binary-search, iterator
---
Recursion is when a function solves a problem by calling itself on a smaller version of the same problem. Each call peels off a little of the work, until the problem is small enough to answer directly. Many structures, such as trees, nested expressions and directories within directories, are naturally recursive, and code that follows their shape is often the clearest way to handle them.

## The two parts

Every recursive function needs:

1. a **base case** that answers directly without recursing, and
2. a **recursive case** that reduces the problem and calls itself, getting closer to the base case each time.

```c
unsigned long factorial(unsigned n) {
    if (n <= 1) return 1;               // base case
    return n * factorial(n - 1);        // recursive case: smaller n
}
```

Without a reachable base case, the function calls itself forever, until the stack runs out.

## How it runs

Each call gets its own stack frame with its own copy of the parameters and locals. `factorial(4)` builds a chain of four frames: 4 waits for 3, which waits for 2, which waits for 1. Then they return in reverse, multiplying as they go. The stack is the "memory" of where each call was.

## Where it shines

```c
struct node { int value; struct node *left, *right; };

int tree_sum(const struct node *n) {
    if (!n) return 0;
    return n->value + tree_sum(n->left) + tree_sum(n->right);
}
```

Trees, recursive descent parsers, evaluating expressions, walking directories, divide-and-conquer algorithms such as merge sort and quicksort, and backtracking searches are all much simpler written recursively.

## The costs

- **Stack depth:** each call uses stack space. Recursing a million levels deep, for example over a long linked list or a degenerate tree, overflows the default 8 MiB stack and crashes. Kernel stacks are much smaller still.
- **Call overhead:** a loop is usually faster for simple linear problems.
- **Repeated work:** naive recursive Fibonacci recomputes the same values exponentially many times. *Memoisation* (caching results) or a loop fixes it.

A *tail call*, where the recursive call is the very last thing the function does, can be turned into a jump by the compiler, using constant stack. C compilers often do this at `-O2`, but it's not guaranteed in C, Rust or Go, so don't rely on it for depth.

## Recursion versus iteration

Any recursion can be rewritten as a loop with an explicit stack data structure. Do that when depth is controlled by untrusted input, because attackers can otherwise crash a recursive parser with deeply nested data.

## Common mistakes

- **A base case that's never reached**, for example with negative input.
- **Unbounded depth on untrusted input.**
- **Mutating shared state** in ways that break the calls that haven't returned yet.

## Where you'll meet it

The recursion lessons in C practice, trees in C data structures, recursive descent in the Rust interpreter course, stack frames in assembly, and stack overflows in the security courses.
