---
related: xss, path-traversal, parser, malformed, idor
---
SQL injection happens when attacker-supplied input becomes part of a database query's *code* instead of being treated as data. The database then runs whatever the attacker wrote: reading other users' records, bypassing logins, changing or deleting data, and sometimes running commands on the server. It has been one of the most damaging web vulnerabilities for over twenty years, and it is completely preventable.

## How it happens

The bug is building a query by pasting strings together:

```go
q := "SELECT * FROM users WHERE name = '" + name + "' AND password_hash = '" + hash + "'"
```

With `name` set to `admin' --`, the query becomes:

```sql
SELECT * FROM users WHERE name = 'admin' --' AND password_hash = '...'
```

`--` starts a comment, so the password check disappears and the attacker logs in as admin. Other payloads add `UNION SELECT` to read other tables, use `OR 1=1` to match every row, or chain extra statements.

## The fix: parameterised queries

Send the query's structure and its values **separately**. The database parses the SQL first, then binds the values purely as data, so no input can change the query's meaning:

```go
row := db.QueryRowContext(ctx,
    "SELECT id, password_hash FROM users WHERE name = $1", name)
```

```c
sqlite3_prepare_v2(db, "SELECT id FROM users WHERE name = ?", -1, &stmt, NULL);
sqlite3_bind_text(stmt, 1, name, -1, SQLITE_TRANSIENT);
```

Every mainstream database driver and ORM supports this. It's the one fix that actually works.

## What doesn't work

- **Escaping quotes by hand:** easy to get wrong across character sets, numeric contexts and database dialects.
- **Blocklists** of words like `SELECT` or `--`: bypassed with case changes, comments, encodings and alternative syntax.
- **Client-side validation:** the attacker doesn't use your form.

## Where parameters can't go

Placeholders work for *values*, not identifiers: you can't bind a table name, a column name or `ASC`/`DESC`. When those must vary, choose them from a fixed allowlist in your own code:

```go
order := map[string]string{"name": "name", "date": "created_at"}[req.Sort]
if order == "" { order = "created_at" }
```

## Limiting the damage

Run the application with a database account that has only the permissions it needs: no `DROP`, no access to unrelated tables, no file or command execution. Then a missed injection is much less catastrophic.

## Common mistakes

- **Concatenating "just this one" value** such as a numeric ID or a sort field.
- **Dynamic SQL inside stored procedures**, which reintroduces the problem.
- **Second-order injection:** data stored safely, then later concatenated into a different query.

## Where you'll meet it

The SQL injection lesson in ethical hacking, application security exercises, and database access in the Go services and database courses.
