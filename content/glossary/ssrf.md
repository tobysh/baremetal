---
related: csrf, firewall, lateral-movement, path-traversal, socket
---
SSRF (server-side request forgery) tricks a server into making network requests on the attacker's behalf. Any feature that fetches a URL supplied by a user, such as "import from URL", link previews, webhooks or image proxies, can be abused to reach places the attacker can't reach directly: internal services, admin panels, databases and cloud metadata endpoints behind the firewall.

## How it happens

A link-preview feature fetches whatever URL it's given:

```go
resp, err := http.Get(r.FormValue("url"))   // fetches anything, from inside your network
```

The attacker submits:

- `http://localhost:8080/admin`: an admin interface that only accepts local connections
- `http://10.0.0.5:6379/`: an internal database with no authentication, because "it's not reachable from outside"
- `http://169.254.169.254/latest/meta-data/iam/security-credentials/`: the cloud metadata service, which on many cloud platforms hands out the server's credentials

The request comes *from* the trusted server, so firewalls and network rules let it through. The 2019 Capital One breach began exactly like this.

## Why blocking hostnames isn't enough

Filtering by looking at the URL string is easily bypassed:

- alternative IP spellings: `http://2130706433/`, `http://0x7f.0.0.1/`, `http://[::ffff:127.0.0.1]/` all mean 127.0.0.1
- a domain the attacker controls that **resolves** to an internal address
- **DNS rebinding:** the name resolves to a public address when you check, and to an internal one when you connect
- **redirects:** an allowed public URL that answers with a redirect to an internal one

## Defences

1. **Allowlist destinations** when you can: only fetch from domains the feature actually needs.
2. **Check the resolved IP address, at connection time**, and refuse private, loopback, link-local and other special ranges. Doing the check inside the dialer means it applies to the address actually connected to, which defeats rebinding:
   ```go
   dialer := &net.Dialer{Control: func(network, address string, c syscall.RawConn) error {
       host, _, _ := net.SplitHostPort(address)
       ip := net.ParseIP(host)
       if ip == nil || ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsUnspecified() {
           return fmt.Errorf("destination %s not allowed", host)
       }
       return nil
   }}
   ```
3. **Re-check on every redirect**, or don't follow redirects.
4. **Allow only `http` and `https`**, not `file://`, `gopher://` or others.
5. **Network-level isolation:** run fetchers in a segment with no route to internal services, and require session tokens for cloud metadata (as AWS IMDSv2 does).
6. **Limit what comes back:** time-outs, size limits, and not returning raw responses to the user.

## Common mistakes

- **Validating the URL string, then letting the HTTP client resolve it again.**
- **Forgetting IPv6** and IPv4-mapped IPv6 addresses.
- **Assuming internal services don't need authentication.**

## Where you'll meet it

The SSRF policy lesson in ethical hacking, outbound request handling in Go services, and cloud and network security discussions in the detection course.
