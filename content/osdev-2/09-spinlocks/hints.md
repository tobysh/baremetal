Two protections, in this order: first `irq_save()` (it saves RFLAGS and runs `cli`), then take the lock. Keep the saved flags to return to the caller.
===
Take the lock by looping while `__atomic_exchange_n(&l->held, 1, __ATOMIC_ACQUIRE)` returns nonzero (the old value was "taken"). `lock_irqsave` returns the flags that `irq_save` gave you.
===
`unlock_irqrestore` does the reverse: first release with `__atomic_store_n(&l->held, 0, __ATOMIC_RELEASE)`, then `irq_restore(flags)`. Restoring first would let an interrupt hit while the lock is still held. The restore only re-enables interrupts if IF was set in the saved flags.
