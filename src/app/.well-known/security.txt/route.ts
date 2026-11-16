import { SITE, absoluteUrl } from "@/lib/site";

// RFC 9116. `Expires` is fixed on purpose (a computed date would make this route dynamic); renew it
// at least yearly, together with SECURITY.md.
const EXPIRES = "2027-11-15T23:59:59.000Z";

export function GET() {
  const body = [
    `Contact: mailto:${SITE.legal.contactEmail}`,
    `Expires: ${EXPIRES}`,
    "Preferred-Languages: en",
    `Canonical: ${absoluteUrl("/.well-known/security.txt")}`,
    `Policy: ${absoluteUrl("/terms")}`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
}
