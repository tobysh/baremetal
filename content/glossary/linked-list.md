---
related: pointer, heap, use-after-free, iterator, hash-table
---
A linked list is a chain of items, called nodes, where each node holds a value and a pointer to the next node. Unlike an array, the nodes needn't sit next to each other in memory: the pointers hold the chain together. The list is reached through a pointer to its first node, the *head*, and the last node's pointer is `NULL`.

```
head → [ 3 | •]→[ 8 | •]→[ 5 | NULL]
```

## In C

```c
struct node { int value; struct node *next; };

struct node *push_front(struct node *head, int v) {
    struct node *n = malloc(sizeof *n);
    if (!n) return head;
    n->value = v;
    n->next = head;
    return n;                         // the new head
}

void free_list(struct node *n) {
    while (n) {
        struct node *next = n->next;  // save before freeing
        free(n);
        n = next;
    }
}
```

## Removing with a pointer to a pointer

Deleting needs to update whichever pointer points *at* the node: either `head` or the previous node's `next`. Walking a `struct node **` handles both without a special case:

```c
void remove_value(struct node **pp, int v) {
    while (*pp) {
        if ((*pp)->value == v) {
            struct node *dead = *pp;
            *pp = dead->next;         // unlink
            free(dead);
            return;
        }
        pp = &(*pp)->next;
    }
}
```

## Arrays versus lists

| Operation | Array | Linked list |
|---|---|---|
| access item *i* | O(1) | O(n): walk from the head |
| insert or remove at the front | O(n): shift everything | O(1) |
| insert or remove after a known node | O(n) | O(1) |
| memory | compact, cache-friendly | a pointer per node, scattered |

In practice arrays (and Rust's `Vec`, Go's slices) win most of the time, because walking scattered nodes defeats the CPU cache. Linked lists earn their place where items are inserted and removed in the middle constantly, where nodes must never move in memory, or inside other structures: hash table buckets, allocator free lists, the kernel's run queues.

## Variants

- **Doubly linked:** each node also points to the previous one, so you can walk both ways and remove a node given only a pointer to it.
- **Circular:** the last node points back to the first, handy for round-robin scheduling.
- **Intrusive:** the `next` pointer lives inside the data structure itself, as in the Linux kernel's `list_head`, avoiding a separate allocation.

## Common mistakes

- **Using a node after freeing it**, as in `free(n); n = n->next;`.
- **Losing the rest of the list** by overwriting `next` before saving it.
- **Forgetting to update the head** when the first node changes.

## Where you'll meet it

The linked list lessons in C data structures, free lists in the allocator course, use-after-free bugs in the security course, and task lists in the OS scheduler.
