"use client";

import Link from "next/link";
import styles from "./dashboard.module.css";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/learning", label: "Learning" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/operations", label: "Operations" },
  { href: "/admin/security", label: "Security" },
];

export function AdminNav({ healthFailing = 0 }: { healthFailing?: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className={styles.navigation}>
      {LINKS.map((l) => {
        const active = l.href === "/admin" ? path === "/admin" : (path.startsWith(l.href) || (l.href === "/admin/learning" && path === "/admin/stuck"));
        return (
          <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined} className={styles.navLink}>
            {l.label}
            {l.href === "/admin/operations" && healthFailing > 0 && (
              <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent-soft px-1.5 py-0.5 text-xs font-semibold text-accent">
                <span aria-hidden="true">!</span>
                {healthFailing}
                <span className="sr-only"> system health {healthFailing === 1 ? "check" : "checks"} failing</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
