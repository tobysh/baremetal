#!/usr/bin/env bash
# Reverses deploy/prod.sh, one confirmed step at a time.
#
#   sudo deploy/uninstall.sh [--dry-run] [--list]
#
# It only touches things listed in /var/lib/baremetal-setup/manifest, i.e. things prod.sh itself created
# or installed. Anything that existed before is never in the manifest and is never touched.
# Every item asks first. Packages and users are checked for use by anything else and need a second,
# typed confirmation if they are. Deleting the database is a separate typed confirmation.
# Journal entries written by the services stay in the systemd journal (journalctl --vacuum-time=1s clears ALL of it).
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/common.sh
. "$HERE/lib/common.sh"
LIST=0
for a in "$@"; do case $a in --dry-run) DRY_RUN=1 ;; --list) LIST=1 ;; -h|--help) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;; *) die "Unknown option: $a" ;; esac; done

[ -f "$BM_MANIFEST" ] || die "No manifest at $BM_MANIFEST: nothing was installed by prod.sh on this machine (or it was already fully uninstalled)."
if [ "$LIST" = 1 ]; then column -t -s $'\t' "$BM_MANIFEST"; exit 0; fi
[ "$DRY_RUN" = 1 ] || [ "$(id -u)" -eq 0 ] || die "Run as root (sudo deploy/uninstall.sh), or use --dry-run."
detect_platform
need_tty
rows() { awk -F'\t' -v t="$1" '$1==t' "$BM_MANIFEST"; }
forget() { [ "$DRY_RUN" = 1 ] || { awk -F'\t' -v t="$1" -v k="$2" '!($1==t && $2==k)' "$BM_MANIFEST" > "$BM_MANIFEST.tmp" && mv "$BM_MANIFEST.tmp" "$BM_MANIFEST"; }; }
REMAINING=0; skip() { warn "kept: $*"; REMAINING=$((REMAINING+1)); }

step "What this installer recorded"
column -t -s $'\t' "$BM_MANIFEST"
say; say "Nothing is removed until you confirm each item. Answer n to keep anything."

# ------------------------------------------------------------ 1. services
step "Services"
for u in $(rows UNIT | cut -f2); do
  if ask "Stop and disable $u?" y; then
    act "stop/disable $u" systemctl disable --now "$u" 2>/dev/null || true
    forget UNIT "$u"; ok "$u stopped and disabled"
  else skip "$u is still enabled"; fi
done

# ------------------------------------------------------------ 2. MongoDB data
step "Database"
mongo_run() { # mongo_run <admin-uri> <js-op>   (uses the app's installed driver)
  local drv=/opt/baremetal-web
  [ -d "$drv/node_modules/mongodb" ] || return 2
  (cd "$drv" && ADMIN_URI=$1 DB=$3 U=$4 OP=$2 node --input-type=module -e '
    import { MongoClient } from "mongodb";
    const c = new MongoClient(process.env.ADMIN_URI, { serverSelectionTimeoutMS: 8000 });
    await c.connect(); const db = c.db(process.env.DB);
    if (process.env.OP === "dropdb") { await db.dropDatabase(); console.log("dropped " + process.env.DB); }
    if (process.env.OP === "dropuser") { await db.command({ dropUser: process.env.U }); console.log("dropped user " + process.env.U); }
    await c.close();')
}
admin_uri=""
need_admin() { [ -n "$admin_uri" ] || { read -r -s -p "MongoDB admin connection string (needs rights to drop users/databases): " admin_uri; echo; }; }
for db in $(rows MONGODB | cut -f2); do
  say "The database '$db' holds ALL learner accounts, progress, XP and sessions. This cannot be undone."
  say "Take a backup first if there is any chance you want it: npm run backup-db -- --verify (before the app is removed)."
  if ask "Delete database '$db'?" n; then
    ask_typed "Really erase every Baremetal record in '$db'?" "DELETE $db" || { skip "database $db"; continue; }
    if [ "$DRY_RUN" = 1 ]; then say "[dry-run] drop database $db"; else need_admin
      if mongo_run "$admin_uri" dropdb "$db" ""; then forget MONGODB "$db"; ok "dropped $db"; else warn "Could not drop it automatically. Do it yourself: mongosh --eval 'db.getSiblingDB(\"$db\").dropDatabase()'"; skip "database $db"; fi; fi
  else skip "database $db"; fi
done
for row in $(rows MONGOUSER | cut -f2,3 --output-delimiter=:); do
  user=${row%%:*}; db=${row##*:}
  if ask "Drop MongoDB user '$user' (on '$db')?" y; then
    if [ "$DRY_RUN" = 1 ]; then say "[dry-run] drop user $user"; else need_admin
      if mongo_run "$admin_uri" dropuser "$db" "$user"; then forget MONGOUSER "$user"; ok "dropped user $user"; else warn "Could not drop it automatically (mongosh: db.getSiblingDB('$db').dropUser('$user'))"; skip "mongo user $user"; fi; fi
  else skip "mongo user $user"; fi
done

# ------------------------------------------------------------ 3. files, links, dirs
step "Files"
remove_file() { # path sha backup
  local path=$1 sha=$2 bak=$3
  safe_path "$path" || { warn "refusing to touch $path (outside the paths this tool manages); remove it yourself if you want"; return; }
  if [ ! -e "$path" ] && [ ! -L "$path" ]; then forget FILE "$path"; return; fi
  local note=""
  case "$path" in */web.env) note=" This file holds AUTH_SECRET, which is not stored anywhere else; without it a restored backup's encrypted data and email queue cannot be read." ;; esac
  [ "$(sha_of "$path" 2>/dev/null || echo x)" = "$sha" ] || note="$note (it has been modified since the installer wrote it)"
  ask "Remove $path?$note" y || { skip "$path"; return; }
  act "rm $path" rm -f -- "$path"
  if [ "$bak" != "-" ] && [ -e "$bak" ]; then
    ask "$path replaced an earlier file; restore the original from $bak?" y && act "restore $bak" mv -- "$bak" "$path"
  fi
  forget FILE "$path"; ok "removed $path"
}
while IFS=$'\t' read -r -u 3 _ path sha bak; do remove_file "$path" "$sha" "${bak:--}"; done 3< <(rows FILE)
for l in $(rows LINK | cut -f2); do
  safe_path "$l" && [ -L "$l" ] && ask "Remove symlink $l?" y && { act "rm $l" rm -f -- "$l"; forget LINK "$l"; ok "removed $l"; }
done
if [ -f /etc/nginx/nginx.conf ] && systemctl is-active --quiet nginx 2>/dev/null; then
  if nginx -t 2>/dev/null; then ask "Reload nginx so the removed site disappears?" y && act "reload nginx" systemctl reload nginx
  else warn "nginx -t fails now; not reloading. Fix the config yourself."; fi
fi
act "systemd daemon-reload" systemctl daemon-reload

step "Directories"
for d in $(rows DIR | cut -f2); do
  safe_path "$d" || { warn "refusing to remove $d (outside managed paths)"; continue; }
  [ -e "$d" ] || { forget DIR "$d"; continue; }
  size=$(du -sh "$d" 2>/dev/null | cut -f1)
  if ask "Delete $d ($size)?" y; then act "rm -rf $d" rm -rf -- "$d"; forget DIR "$d"; ok "removed $d"; else skip "$d"; fi
done

# ------------------------------------------------------------ 4. users and groups
step "System users and groups"
for u in $(rows USER | cut -f2); do
  getent passwd "$u" >/dev/null || { forget USER "$u"; continue; }
  procs=$(pgrep -u "$u" -c 2>/dev/null || true)
  files=$(find /srv /home /var /etc /opt /usr/local -xdev -user "$u" -not -path '/opt/baremetal-*' -not -path '/proc/*' 2>/dev/null | head -5 || true)
  if [ "${procs:-0}" -gt 0 ] || [ -n "$files" ]; then
    warn "User $u still has ${procs:-0} running process(es) and/or files outside the installer's paths:"; [ -n "$files" ] && printf '   %s\n' $files
    ask_typed "Delete user $u anyway?" "yes" || { skip "user $u"; continue; }
  elif ! ask "Delete system user $u?" y; then skip "user $u"; continue; fi
  act "userdel $u" userdel "$u" 2>/dev/null || true; forget USER "$u"; ok "removed user $u"
done
for g in $(rows GROUP | cut -f2); do
  getent group "$g" >/dev/null || { forget GROUP "$g"; continue; }
  members=$(getent group "$g" | cut -d: -f4)
  [ -z "$members" ] || warn "Group $g still lists members: $members"
  if ask "Delete group $g?" y; then act "groupdel $g" groupdel "$g" 2>/dev/null || warn "groupdel failed (still a primary group of a remaining user?)"; forget GROUP "$g"; ok "removed group $g"; else skip "group $g"; fi
done

# ------------------------------------------------------------ 5. packages
step "Packages"
say "Only packages that prod.sh itself installed are offered. Packages that were already on the system are never listed."
say "Each package is checked for installed software that depends on it and for other obvious uses. Default answer is NO."
usage_evidence() { # prints reasons a package may be used by something else
  local p=$1 rd; rd=$(pm_rdeps "$p" | grep -vx "$p" | head -8 | tr '\n' ' ')
  [ -z "$rd" ] || echo "other installed packages depend on it: $rd"
  case $p in
    nginx) local n; n=$(ls /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null | grep -v -e '^$' -e ':$' -e '^baremetal.conf$' -e '^default' | wc -l)
           [ "$n" -gt 0 ] && echo "nginx has $n other site/config file(s) in sites-enabled or conf.d"
           systemctl is-active --quiet nginx 2>/dev/null && echo "nginx is running now (check: ss -ltnp | grep nginx)" ;;
    nodejs*|npm*) ls /usr/lib/node_modules /usr/local/lib/node_modules 2>/dev/null | grep -v -e '^npm$' -e '^corepack$' -e ':$' -e '^$' | head -3 | sed 's/^/global npm package present: /'
           pgrep -x node >/dev/null && echo "a node process is running now" ;;
    gcc|binutils|glibc-devel|libc6-dev|rust*|go|golang*) echo "build toolchain: commonly used for other development; this cannot be detected reliably" ;;
    qemu*|bubblewrap) pgrep -f "${p%%-*}" >/dev/null 2>&1 && echo "a $p related process is running now"
           [ "$p" = bubblewrap ] && command -v flatpak >/dev/null && echo "flatpak is installed and uses bubblewrap" ;;
  esac
}
removed_any=0
process_pkg() {
  local p=$1 kind=$2 ev
  pm_is_installed "$p" || { forget PKG "$p"; return 0; }
  ev=$(usage_evidence "$p" || true)
  if [ -n "$ev" ]; then
    warn "$p ($kind) may be used by something else:"; printf '     - %s\n' "$ev"
    ask_typed "Remove $p anyway?" "remove $p" || { skip "package $p"; return 0; }
  else
    ask "Remove $p ($kind, installed by prod.sh)?" n || { skip "package $p"; return 0; }
  fi
  if act "remove $p" pm_remove "$p"; then forget PKG "$p"; ok "removed $p"; removed_any=1; else warn "could not remove $p (the package manager refused, usually because something requires it)"; skip "package $p"; fi
}
for p in $(rows PKG | awk -F'\t' '$3=="explicit"{print $2}'); do process_pkg "$p" "requested"; done
deps=$(rows PKG | awk -F'\t' '$3=="dep"{print $2}')
if [ -n "$deps" ]; then
  say; say "$(echo "$deps" | wc -l) dependency package(s) were pulled in by those. For each: y = remove, n = keep, a = remove all remaining that nothing else uses, q = stop."
  all=0
  for p in $deps; do
    pm_is_installed "$p" || { forget PKG "$p"; continue; }
    ev=$(usage_evidence "$p" || true)
    if [ -n "$ev" ]; then warn "$p is in use: $ev"; ask_typed "Remove $p anyway?" "remove $p" || { skip "dependency $p"; continue; }
      act "remove $p" pm_remove "$p" && { forget PKG "$p"; ok "removed $p"; } || skip "dependency $p"; continue; fi
    if [ "$all" = 0 ]; then
      read -r -p "Remove dependency $p? [y/N/a/q] " ans
      case "$ans" in a|A) all=1 ;; q|Q) skip "remaining dependencies"; break ;; y|Y) ;; *) skip "dependency $p"; continue ;; esac
    fi
    if act "remove $p" pm_remove "$p"; then forget PKG "$p"; ok "removed $p"; else skip "dependency $p"; fi
  done
fi

# ------------------------------------------------------------ 6. the manifest itself
step "Finishing"
left=$(wc -l < "$BM_MANIFEST" 2>/dev/null || echo 0)
if [ "$DRY_RUN" = 1 ]; then say "[dry-run] nothing was changed."; exit 0; fi
if [ "$left" -eq 0 ]; then
  rm -f -- "$BM_MANIFEST" "$BM_MANIFEST.tmp"; rmdir "$BM_STATE_DIR" 2>/dev/null || true
  ok "Everything prod.sh installed has been removed; the manifest is gone, so this machine no longer records that Baremetal was here."
  say "Not removed (not ours to remove): systemd journal entries, shell history, backups you made, your checkout, and anything that existed before the install."
else
  warn "$left item(s) kept and still recorded in $BM_MANIFEST. Re-run this script any time to finish."
fi
