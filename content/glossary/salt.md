---
related: hash, nonce, constant-time, hmac, privilege-escalation
---
A salt is random data added to a password before it is hashed, and stored alongside the hash. Each password gets its own salt, so two users with the same password end up with different hashes, and an attacker can't attack every password at once with precomputed tables.

## The problem without salt

Suppose a site stores `sha256(password)`. When its database leaks:

- Every user with the password `123456` has the **same** hash, so cracking one cracks them all, and the attacker can see at a glance which passwords are most popular.
- The attacker can use **precomputed tables** (rainbow tables) of hashes for billions of likely passwords, reversing most of them instantly.

## How salt fixes it

```
user   salt (random, 16 bytes)     hash = H(salt ‖ password)
ana    9f2c…e1                     5b7a…
ben    41d0…7a                     c39e…   ← same password as ana, different hash
```

Now precomputed tables are useless (they'd need a table per salt), and each password must be attacked separately. The salt is **not secret**: it's stored right next to the hash, because it's needed to verify the password at login.

## Salt is not enough: make it slow

Salt alone doesn't stop an attacker guessing passwords for one account: SHA-256 is fast enough to test billions of guesses per second on a GPU. Password hashing therefore uses functions that are deliberately slow and memory-hungry, with the salt built in:

| Function | Notes |
|---|---|
| **Argon2id** | current recommendation; tunable time and memory |
| **scrypt** | memory-hard; widely available |
| **bcrypt** | older but still acceptable; 72-byte password limit |
| **PBKDF2** | iterated HMAC; acceptable with very high iteration counts |

These libraries generate the salt and store it, along with their parameters, in the output string:

```
$argon2id$v=19$m=65536,t=3,p=4$c2FsdHNhbHRzYWx0$Wq3l9…
```

so verification just passes the stored string and the password back to the library.

## Pepper

Some systems add a *pepper*: a secret key, kept outside the database (in configuration or a hardware module), mixed into every hash, often as an HMAC. If only the database leaks, the hashes can't be cracked at all.

## Common mistakes

- **One salt for every user**, which defeats the purpose.
- **Short or predictable salts.** Use at least 16 random bytes from a secure generator.
- **A fast hash with a salt** and calling it done.
- **Comparing hashes with `==`.** Use the library's verify function, which compares in constant time.

## Where you'll meet it

The salted stretching lesson in the crypto course, password storage in web security, and password cracking exercises in ethical hacking.
