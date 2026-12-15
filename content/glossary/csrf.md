---
related: xss, ssrf, idor, hmac, nonce
---
CSRF (cross-site request forgery) tricks a user's browser into sending a request to a site where they're signed in, without the user meaning to. Because browsers attach the site's cookies automatically, the request arrives looking exactly like a genuine action by that user: changing their email address, transferring money, deleting their account.

## How it happens

You're signed in to `bank.example`. You visit an unrelated page that contains:

```html
<form action="https://bank.example/transfer" method="POST" id="f">
  <input type="hidden" name="to" value="attacker">
  <input type="hidden" name="amount" value="1000">
</form>
<script>document.getElementById("f").submit()</script>
```

Your browser submits the form to the bank, with your session cookie attached. If the bank only checks the cookie, the transfer goes through. The attacker never sees the response; they don't need to, because the damage is the action itself.

## Defences

**SameSite cookies.** The `SameSite` cookie attribute tells the browser not to send the cookie with requests started by other sites:

```
Set-Cookie: session=…; Secure; HttpOnly; SameSite=Lax
```

`Lax` (the default in modern browsers) blocks cookies on cross-site POSTs while allowing ordinary links; `Strict` blocks them on all cross-site requests. This alone stops most CSRF.

**CSRF tokens.** The server puts a random, unguessable token in each form, tied to the user's session, and rejects any state-changing request without the right token. The attacker's page can't read the token (the same-origin policy prevents it), so it can't forge a valid request. Compare tokens in constant time.

**Checking `Origin` and `Sec-Fetch-Site`.** Browsers send headers saying where a request came from. Rejecting state-changing requests whose `Origin` isn't your own site, or whose `Sec-Fetch-Site` is `cross-site`, is a strong, simple check.

```go
func sameOrigin(r *http.Request) bool {
    if s := r.Header.Get("Sec-Fetch-Site"); s != "" {
        return s == "same-origin" || s == "none"
    }
    return r.Header.Get("Origin") == "https://bank.example"
}
```

## Rules that make it manageable

- **Never change state on GET.** Links and images can trigger GETs from anywhere; keep them read-only.
- **Protect every state-changing endpoint**, including logout and settings.
- **XSS defeats CSRF defences**: script running on your own origin can read tokens and send same-origin requests. Fixing XSS comes first.

## Common mistakes

- **Relying on POST alone.** Forms can POST across sites.
- **Accepting a missing token** as valid.
- **Tokens leaked in URLs**, which end up in logs and `Referer` headers.

## Where you'll meet it

The CSRF check lesson in application security, session cookie handling in web security, and form handling in Go services.
