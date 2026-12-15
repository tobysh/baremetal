---
related: csrf, sql-injection, privilege-escalation, path-traversal, xss
---
IDOR (insecure direct object reference) is when an application lets a user access a record just by naming its ID, without checking that the record belongs to them. Change `/invoices/1041` to `/invoices/1042` in the address bar and you see someone else's invoice. It is one of the most common serious web vulnerabilities, because it needs no special tools, just curiosity.

## How it happens

The handler checks that the user is *signed in*, but not that they're *allowed to see this particular record*:

```go
func getInvoice(w http.ResponseWriter, r *http.Request) {
    user := mustUser(r)                               // authenticated: yes
    inv, err := store.Invoice(r.PathValue("id"))      // but whose invoice is it?
    if err != nil { http.NotFound(w, r); return }
    json.NewEncoder(w).Encode(inv)                    // leaks other users' data
}
```

The same flaw appears in updates (`PUT /accounts/7/email`), deletes, file downloads (`/files?id=…`), hidden form fields (`<input name="user_id" value="42">`) and API endpoints called directly by mobile apps.

## The fix: check ownership on every access

Authorisation must be enforced on the server, for every object, every time:

```go
inv, err := store.InvoiceForOwner(r.PathValue("id"), user.ID)  // WHERE id = $1 AND owner_id = $2
if errors.Is(err, store.ErrNotFound) {
    http.NotFound(w, r)       // same answer whether it doesn't exist or isn't theirs
    return
}
```

Folding the owner into the query makes it impossible to forget, and returning "not found" rather than "forbidden" avoids confirming that the record exists.

## Random IDs help, but don't fix it

Using unguessable identifiers such as UUIDs instead of sequential numbers makes IDOR harder to exploit, since attackers can't just count. But IDs leak through URLs, logs, shared links and other API responses. Unpredictable IDs are a useful extra layer, never a substitute for the check.

## Related access-control bugs

IDOR is one case of *broken access control*, the top category in the OWASP Top 10. Others include:

- **vertical escalation:** an ordinary user reaching admin functions because the endpoint only checks sign-in
- **mass assignment:** a user setting fields such as `role` or `owner_id` by adding them to a request body
- **trusting the client:** IDs or roles taken from hidden fields, cookies or headers the user can edit

## Common mistakes

- **Checking in the UI only**: hiding the button doesn't protect the endpoint.
- **Checking on read but not on update or delete.**
- **Different errors for "doesn't exist" and "not yours".**

## Where you'll meet it

The IDOR lesson in ethical hacking, access control exercises in application security, and authorisation in the Go services course.
