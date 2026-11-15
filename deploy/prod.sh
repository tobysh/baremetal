#!/usr/bin/env bash
# Sets up a single-host Baremetal production deployment (the systemd layout in docs/production.md).
#
#   sudo deploy/prod.sh [--dry-run] [--yes] [--no-packages] [--no-nginx]
#
# Principles:
#  * Nothing is changed without a plan you have confirmed; --dry-run prints every action and changes nothing.
#  * It only ever records what IT created or installed in /var/lib/baremetal-setup/manifest. Software,
#    users, files and databases that already existed are never recorded, so deploy/uninstall.sh never touches them.
#  * It does not edit existing config: no changes to mongod.conf, nginx.conf, firewalls, other sites, or your PATH.
#  * It does not obtain certificates, open ports or install MongoDB (those are your decisions; see below).
#  * Supported: Linux with systemd and apt, dnf, zypper or pacman. Not macOS/BSD/OpenRC (see docs/production.md).
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/.." && pwd)"
# shellcheck source=lib/common.sh
. "$HERE/lib/common.sh"

NO_PACKAGES=0; NO_NGINX=0
for a in "$@"; do case $a in
  --dry-run) DRY_RUN=1 ;; --yes) ASSUME_YES=1 ;; --no-packages) NO_PACKAGES=1 ;; --no-nginx) NO_NGINX=1 ;;
  -h|--help) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
  *) die "Unknown option: $a" ;; esac; done

WEB_DIR=/opt/baremetal-web; RUNNER_DIR=/opt/baremetal-runner; CONF_DIR=/etc/baremetal
WEB_USER=baremetal-web; RUNNER_USER=baremetal-runner; EXEC_GROUP=baremetal-exec
STAGE=""
cleanup() { if [ -n "$STAGE" ]; then rm -rf -- "$STAGE"; fi; }
trap cleanup EXIT

# ---------------------------------------------------------------- preflight
step "Checking this machine"
detect_platform
[ -f "$REPO/package.json" ] && [ -d "$REPO/content" ] || die "Run this from a Baremetal checkout (deploy/prod.sh)."
if [ "$DRY_RUN" = 0 ] && [ "$(id -u)" -ne 0 ]; then die "Run as root (sudo deploy/prod.sh), or use --dry-run to preview."; fi
say "OS: $OS_NAME   package manager: $PM   repo: $REPO"
[ "$(stat -fc %T /sys/fs/cgroup 2>/dev/null)" = cgroup2fs ] || die "cgroup v2 is required for the runner's per-job limits (stat -fc %T /sys/fs/cgroup must print cgroup2fs). On older systems boot with systemd.unified_cgroup_hierarchy=1."
[ "$(uname -m)" = x86_64 ] || warn "Architecture $(uname -m): the osdev track needs x86-64 QEMU and the assembly track needs x86-64; other lessons may work."
BUILD_USER="${SUDO_USER:-}"; [ -n "$BUILD_USER" ] && [ "$BUILD_USER" != root ] || { BUILD_USER=root; warn "No SUDO_USER: npm will build as root."; }

# Reject an unreviewed working tree before packages, users or services can change.
if [ "$DRY_RUN" = 0 ]; then
  git -C "$REPO" rev-parse --verify HEAD >/dev/null || die "A committed Git checkout is required to build a release."
  checkout_status="$(git -C "$REPO" status --porcelain)" || die "Cannot inspect the release checkout."
  [ -z "$checkout_status" ] || die "Commit or stash local changes before deploying: releases are built from git archive HEAD."
fi

# ---------------------------------------------------------------- questions
step "Configuration"
say "Answers are written to $CONF_DIR/web.env (root, mode 0600). Leave optional ones empty."
ask_value BM_SITE_URL "Public site URL (https://...)" ""
case "$BM_SITE_URL" in https://*) ;; *) die "The site URL must start with https:// (production refuses to start otherwise)." ;; esac
BM_DOMAIN="${BM_SITE_URL#https://}"
[[ "$BM_DOMAIN" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]] || die "Use an HTTPS origin with a DNS hostname and no port, path, query or fragment."
ask_value BM_LEGAL_ENTITY_NAME "Legal entity name" ""
ask_value BM_LEGAL_ADDRESS "Legal address" ""
ask_value BM_LEGAL_CONTACT_EMAIL "Legal contact email" ""
ask_value BM_EMAIL_FROM "Sender, e.g. Baremetal <no-reply@$BM_DOMAIN>" "Baremetal <no-reply@$BM_DOMAIN>"
ask_value BM_SMTP_URL "SMTP URL (smtps://user:pass@host:465, password percent-encoded)" "" secret
ask_value BM_ANTHROPIC_API_KEY "Anthropic API key for the tutor (optional)" "" secret
for v in BM_LEGAL_ENTITY_NAME BM_LEGAL_ADDRESS BM_LEGAL_CONTACT_EMAIL BM_SMTP_URL BM_EMAIL_FROM; do [ -n "${!v}" ] || die "$v is required in production."; done

MONGO_DB=baremetal; MONGO_USER=baremetal; MONGO_MODE=${BM_MONGO_MODE:-}
if [ -z "$MONGO_MODE" ]; then
  say; say "MongoDB (this script does not install it: packages differ by distro and need vendor repositories)."
  say "  1) create an application user on a MongoDB that is already running here"
  say "  2) I will give a full connection string (managed MongoDB, another host, an existing user)"
  ask_value MONGO_MODE "Choose 1 or 2" "2"
fi
MONGODB_URI=""
case $MONGO_MODE in
  1) command -v mongod >/dev/null || command -v mongosh >/dev/null || warn "No mongod/mongosh found on PATH; I will still try to reach the server."
     ask_value BM_MONGO_HOST "MongoDB host:port" "127.0.0.1:27017"
     ask_value BM_MONGO_ADMIN_URI "Admin connection string able to create users (empty if the server has no authentication)" "" secret ;;
  2) ask_value BM_MONGODB_URI "MongoDB connection string for the app (user needs readWrite on the app database)" "" secret
     MONGODB_URI="$BM_MONGODB_URI"; [ -n "$MONGODB_URI" ] || die "MONGODB_URI is required." ;;
  *) die "Choose 1 or 2." ;;
esac
# Validate values before the first package/user/filesystem mutation.
for v in BM_SITE_URL BM_LEGAL_ENTITY_NAME BM_LEGAL_ADDRESS BM_LEGAL_CONTACT_EMAIL BM_EMAIL_FROM BM_SMTP_URL BM_ANTHROPIC_API_KEY MONGODB_URI; do
  env_assignment "$v" "${!v}" >/dev/null
done
DO_NGINX=0
if [ "$NO_NGINX" = 0 ] && ask "Install an nginx site for $BM_DOMAIN (only if its certificates already exist; no certificates are requested)?" y; then DO_NGINX=1; fi
START_NOW=0; ask "Start the services when everything is installed?" y && START_NOW=1

# ---------------------------------------------------------------- plan
ROLES='gcc|gcc|gcc libc6-dev binutils|gcc glibc-devel binutils|gcc binutils|gcc glibc-devel binutils
bwrap|bwrap|bubblewrap|bubblewrap|bubblewrap|bubblewrap
qemu-system-x86_64|qemu-system-x86_64|qemu-system-x86|qemu-system-x86-core|qemu-system-x86|qemu-x86
rustc|rustc|rustc|rust|rust|rust
go|go|golang-go|golang|go|go
node|node|nodejs npm|nodejs npm|nodejs npm|nodejs22 npm22
nginx|nginx|nginx|nginx|nginx|nginx'
have_sys() { [ -x "/usr/bin/$1" ] || [ -x "/usr/local/bin/$1" ]; }
col() { case $PM in apt) echo 3 ;; dnf) echo 4 ;; pacman) echo 5 ;; zypper) echo 6 ;; esac; }
MISSING_PKGS=()
if [ "$NO_PACKAGES" = 0 ]; then
  while IFS='|' read -r role cmd rest; do
    [ "$role" = nginx ] && [ "$DO_NGINX" = 0 ] && continue
    have_sys "$cmd" && continue
    pk=$(echo "$role|$cmd|$rest" | cut -d'|' -f"$(col)")
    MISSING_PKGS+=("$pk")
  done <<<"$ROLES"
  if have_sys node && [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then warn "Node $(node -v) is older than 22; the build needs Node 22+. Install a newer Node before continuing (the script will not replace yours)."; fi
fi

step "Plan"
say "Will do, in this order:"
[ "${#MISSING_PKGS[@]}" -gt 0 ] && say "  - install packages (plus their dependencies): ${MISSING_PKGS[*]}" || say "  - install no packages (everything needed is already present)"
say "  - create system users $WEB_USER, $RUNNER_USER and group $EXEC_GROUP (no login, no home)"
say "  - build the app in a temporary directory, then install it to $WEB_DIR and the runner to $RUNNER_DIR (root-owned)"
say "  - write $CONF_DIR/web.env with a freshly generated AUTH_SECRET"
[ "$MONGO_MODE" = 1 ] && say "  - create MongoDB user '$MONGO_USER' (readWrite on '$MONGO_DB' only)"
say "  - install systemd units baremetal-runner, baremetal-web, baremetal-email (+timer) into /etc/systemd/system"
[ "$DO_NGINX" = 1 ] && say "  - add one nginx site file for $BM_DOMAIN if certificates exist; existing nginx config is not edited"
say "Will NOT: edit mongod.conf, open firewall ports, request certificates, touch other sites or databases, remove anything."
say "Everything it creates is listed in $BM_MANIFEST so deploy/uninstall.sh can reverse it."
[ "$ASSUME_YES" = 1 ] || ask "Proceed?" n || die "Cancelled. Nothing was changed."

# ---------------------------------------------------------------- packages
install_packages() {
  [ "${#MISSING_PKGS[@]}" -gt 0 ] || return 0
  step "Installing packages"
  local before after p explicit=()
  # Flatten "pkg pkg" cells.
  read -ra explicit <<<"${MISSING_PKGS[*]}"
  if [ "$DRY_RUN" = 1 ]; then say "[dry-run] $PM install ${explicit[*]}"; return; fi
  before=$(mktemp); after=$(mktemp)
  pm_list_installed >"$before"
  pm_install "${explicit[@]}"
  pm_list_installed >"$after"
  # Record every package that is newly present (requested ones as explicit, the rest as dependencies).
  while read -r p; do
    if printf '%s\n' "${explicit[@]}" | grep -qx "$p"; then record PKG "$p" explicit; else record PKG "$p" dep; fi
  done < <(comm -13 "$before" "$after")
  rm -f "$before" "$after"
  ok "installed; each new package was recorded"
}
[ "$NO_PACKAGES" = 1 ] || install_packages
if [ "$DRY_RUN" = 0 ]; then
  command -v node >/dev/null || die "Node.js is missing."
  [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || die "Node $(node -v) found; Node 22+ is required. Install it (e.g. from nodesource or your distro's nodejs22) and re-run."
  for c in gcc bwrap qemu-system-x86_64 rustc go; do have_sys "$c" || die "$c is not in /usr/bin or /usr/local/bin, where the runner unit looks for it. Install it system-wide."; done
  bwrap --unshare-user --unshare-pid --ro-bind / / true 2>/dev/null || warn "bubblewrap cannot create a user namespace here (kernel.unprivileged_userns_clone / user.max_user_namespaces?). The runner will not work until that is allowed."
fi

# ---------------------------------------------------------------- users
step "System users"
nologin="$(command -v nologin || echo /usr/sbin/nologin)"
mkgroup() { getent group "$1" >/dev/null && { ok "group $1 already exists (left as is, not recorded)"; return; }; act "groupadd $1" groupadd --system "$1"; record GROUP "$1"; ok "created group $1"; }
mkuser()  { getent passwd "$1" >/dev/null && { ok "user $1 already exists (left as is, not recorded)"; return; }; act "useradd $1" useradd --system --no-create-home --shell "$nologin" --user-group "$1"; record USER "$1"; ok "created user $1"; }
mkgroup "$EXEC_GROUP"; mkuser "$WEB_USER"; mkuser "$RUNNER_USER"
# The web user joins the exec group (via the unit's SupplementaryGroups); the runner owns the socket with that group.

# ---------------------------------------------------------------- build
step "Building (as $BUILD_USER, in a temporary directory)"
if [ "$DRY_RUN" = 1 ]; then say "[dry-run] copy sources, npm ci, npm run build, stage runner subset"; else
  STAGE="$(mktemp -d /var/tmp/baremetal-build.XXXXXX)"; chown "$BUILD_USER" "$STAGE"
  mkdir "$STAGE/web" "$STAGE/runner"; chown "$BUILD_USER" "$STAGE/web" "$STAGE/runner"
  git -C "$REPO" archive HEAD | tar -C "$STAGE/web" -xf -
  as_build() { if [ "$BUILD_USER" = root ]; then "$@"; else runuser -u "$BUILD_USER" -- "$@"; fi; }
  ( cd "$STAGE/web" && chown -R "$BUILD_USER" . \
      && as_build npm ci --include=dev --no-audit --no-fund \
      && as_build env NEXT_PUBLIC_SITE_URL="$BM_SITE_URL" npm run build )
  # Runner: only what it needs (docs/deployment-hardening.md, "Separate runner service").
  ( cd "$STAGE/web" && cp -a package.json package-lock.json tsconfig.json content "$STAGE/runner/" \
      && mkdir -p "$STAGE/runner/scripts" "$STAGE/runner/src/lib" \
      && cp scripts/runner-service.mts scripts/runner-host.mts "$STAGE/runner/scripts/" \
      && cp src/lib/runner-engine.ts src/lib/runner-types.ts src/lib/runner-protocol.ts src/lib/runner-resources.ts src/lib/gamification.ts src/lib/learning.ts src/lib/verdict.ts "$STAGE/runner/src/lib/" \
      && cp -a src/lib/curriculum src/lib/kernel "$STAGE/runner/src/lib/" )
  ( cd "$STAGE/runner" && chown -R "$BUILD_USER" . && as_build npm ci --include=dev --no-audit --no-fund )
  # The runner entry must at least load its imports (a missing library file shows up here, not at 3 a.m.).
  ( cd "$STAGE/runner" && as_build node --import tsx -e "await import('./scripts/runner-service.mts')" ) || die "The runner subset failed to load; the file list in this script is out of date with the code."
  ok "built"
fi

# ---------------------------------------------------------------- install release
install_release() { # install_release stage dir owner
  local src=$1 dir=$2
  if [ -e "$dir" ] && ! recorded DIR "$dir"; then die "$dir already exists and was not created by this installer. Move it away or choose to upgrade it yourself."; fi
  if [ -e "$dir" ]; then
    ask "$dir exists from a previous run. Replace its contents with this build?" n || die "Cancelled."
    act "systemctl stop (releases are replaced while stopped)" systemctl stop baremetal-web baremetal-runner 2>/dev/null || true
    act "remove old $dir" rm -rf -- "$dir"
  fi
  act "install $dir" cp -a "$src" "$dir"
  act "chown root $dir" chown -R root:root "$dir"
  act "chmod $dir" chmod -R go-w,a+rX "$dir"
  record DIR "$dir"; ok "installed $dir"
}
step "Installing the release"
install_release "$STAGE/web" "$WEB_DIR"
install_release "$STAGE/runner" "$RUNNER_DIR"
act "writable .next/cache" install -d -o "$WEB_USER" -g "$WEB_USER" -m 0750 "$WEB_DIR/.next/cache"

# ---------------------------------------------------------------- files
put_file() { # put_file src dest mode
  local src=$1 dest=$2 mode=$3 bak=-
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    if recorded FILE "$dest"; then bak="$(manifest_field FILE "$dest" 4)"
    else ask "$dest exists and was not created by this installer. Back it up and replace it?" n || { warn "skipped $dest"; return 1; }
      bak="$dest.bm-backup-$(date +%s)"; act "back up $dest" cp -a "$dest" "$bak"; fi
  fi
  act "write $dest" install -D -m "$mode" -o root -g root "$src" "$dest"
  [ "$DRY_RUN" = 1 ] || record FILE "$dest" "$(sha_of "$src")" "${bak:--}"
  ok "wrote $dest"
}
step "Configuration file"
if [ ! -d "$CONF_DIR" ]; then act "mkdir $CONF_DIR" install -d -m 0750 -o root -g root "$CONF_DIR"; record DIR "$CONF_DIR"; fi
AUTH_SECRET_NEW=""
if [ "$DRY_RUN" = 0 ]; then
  if [ -e "$CONF_DIR/web.env" ] && recorded FILE "$CONF_DIR/web.env" && ! ask "$CONF_DIR/web.env exists. Regenerate it (this REPLACES AUTH_SECRET and signs everyone out)?" n; then
    ok "keeping existing $CONF_DIR/web.env"
  else
    AUTH_SECRET_NEW="$(head -c 48 /dev/urandom | base64 -w0)"
    if [ "$MONGO_MODE" = 1 ]; then MONGO_PASSWORD="$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')"; MONGODB_URI="mongodb://$MONGO_USER:$MONGO_PASSWORD@$BM_MONGO_HOST/$MONGO_DB?authSource=$MONGO_DB"; fi
    tmp="$(mktemp)"; chmod 0600 "$tmp"
    {
      env_assignment NEXT_PUBLIC_SITE_URL "$BM_SITE_URL"
      env_assignment TRUSTED_PROXY_HOPS 1
      env_assignment AUTH_SECRET "$AUTH_SECRET_NEW"
      env_assignment MONGODB_URI "$MONGODB_URI"
      env_assignment MONGODB_DB "$MONGO_DB"
      env_assignment SMTP_URL "$BM_SMTP_URL"
      env_assignment EMAIL_FROM "$BM_EMAIL_FROM"
      env_assignment LEGAL_ENTITY_NAME "$BM_LEGAL_ENTITY_NAME"
      env_assignment LEGAL_ADDRESS "$BM_LEGAL_ADDRESS"
      env_assignment LEGAL_CONTACT_EMAIL "$BM_LEGAL_CONTACT_EMAIL"
      if [ -n "$BM_ANTHROPIC_API_KEY" ]; then env_assignment ANTHROPIC_API_KEY "$BM_ANTHROPIC_API_KEY"; fi
    } >"$tmp"
    put_file "$tmp" "$CONF_DIR/web.env" 0600; rm -f "$tmp"
    warn "AUTH_SECRET is not stored in the database. Copy it from $CONF_DIR/web.env into your password manager NOW."
  fi
else say "[dry-run] write $CONF_DIR/web.env with a generated AUTH_SECRET"; fi

# ---------------------------------------------------------------- MongoDB user
[ "$MONGO_MODE" = 1 ] && [ "$DRY_RUN" = 1 ] && say "[dry-run] create MongoDB user $MONGO_USER (readWrite on $MONGO_DB) via the admin connection"
if [ "$MONGO_MODE" = 1 ] && [ "$DRY_RUN" = 0 ] && [ -n "${MONGO_PASSWORD:-}" ]; then
  step "MongoDB application user"
  out=$(cd "$WEB_DIR" && ADMIN_URI="${BM_MONGO_ADMIN_URI:-mongodb://$BM_MONGO_HOST}" DB="$MONGO_DB" U="$MONGO_USER" P="$MONGO_PASSWORD" node --input-type=module -e '
    import { MongoClient } from "mongodb";
    const c = new MongoClient(process.env.ADMIN_URI, { serverSelectionTimeoutMS: 8000 });
    await c.connect();
    const db = c.db(process.env.DB);
    const existing = (await db.listCollections().toArray()).length;
    await db.command({ createUser: process.env.U, pwd: process.env.P, roles: [{ role: "readWrite", db: process.env.DB }] });
    console.log("created existing=" + existing);
    await c.close();') || die "Could not create the MongoDB user (is the server reachable, and is the admin URI right? If the user already exists choose mode 2 with its URI)."
  record MONGOUSER "$MONGO_USER" "$MONGO_DB"
  existing="${out##*existing=}"
  if [ "${existing:-0}" = 0 ]; then record MONGODB "$MONGO_DB"; ok "created user $MONGO_USER; database $MONGO_DB is empty, so uninstall may drop it"
  else warn "Database '$MONGO_DB' already had $existing collections: it is NOT recorded as ours, so uninstall will never drop it."; fi
  [ -z "${BM_MONGO_ADMIN_URI:-}" ] && warn "That MongoDB accepted a connection without credentials: authentication looks DISABLED. Enable it in mongod.conf yourself (security.authorization: enabled) - this script does not edit it."
fi

# ---------------------------------------------------------------- units
step "systemd units"
for u in baremetal-runner.service baremetal-web.service baremetal-email.service baremetal-email.timer; do put_file "$REPO/deploy/systemd/$u" "/etc/systemd/system/$u" 0644; done
act "daemon-reload" systemctl daemon-reload
for u in baremetal-runner.service baremetal-web.service baremetal-email.timer; do record UNIT "$u"; done
if grep -q "mongod.service" "$REPO/deploy/systemd/baremetal-email.service" && ! systemctl cat mongod.service >/dev/null 2>&1; then warn "baremetal-email.service references mongod.service, which is not a unit here (managed or remote MongoDB). 'After=' on a missing unit is harmless."; fi

# ---------------------------------------------------------------- nginx
if [ "$DO_NGINX" = 1 ]; then
  step "nginx site"
  cert="/etc/letsencrypt/live/$BM_DOMAIN"
  if [ ! -r "$cert/fullchain.pem" ]; then
    warn "No certificate at $cert. Skipping the nginx site. After obtaining one (certbot certonly ...), copy deploy/nginx/baremetal.conf yourself, replacing example.com, or re-run this script."
  elif [ "$DRY_RUN" = 1 ]; then say "[dry-run] write nginx site for $BM_DOMAIN"
  else
    if [ -d /etc/nginx/sites-available ]; then site=/etc/nginx/sites-available/baremetal.conf; link=/etc/nginx/sites-enabled/baremetal.conf; else site=/etc/nginx/conf.d/baremetal.conf; link=""; fi
    tmp="$(mktemp)"; sed "s/example\.com/$BM_DOMAIN/g" "$REPO/deploy/nginx/baremetal.conf" >"$tmp"
    put_file "$tmp" "$site" 0644; rm -f "$tmp"
    [ -n "$link" ] && [ ! -e "$link" ] && { ln -s "$site" "$link"; record LINK "$link"; }
    if nginx -t 2>/dev/null; then ok "nginx config valid (not reloaded yet)"; else warn "nginx -t failed with the new site; fix or remove $site before reloading nginx. Existing sites are untouched."; fi
  fi
fi

# ---------------------------------------------------------------- start
if [ "$START_NOW" = 1 ]; then
  step "Starting"
  for u in baremetal-runner.service baremetal-web.service; do act "enable and start $u" systemctl enable --now "$u"; done
  act "enable the email timer" systemctl enable --now baremetal-email.timer
  if [ "$DRY_RUN" = 0 ]; then
    sleep 4
    for i in 1 2 3 4 5 6 7 8; do curl -fsS -o /dev/null http://127.0.0.1:3000/robots.txt && { ok "web answers on 127.0.0.1:3000"; break; }; sleep 2; [ "$i" = 8 ] && warn "web did not answer; run: journalctl -u baremetal-web -n 50"; done
    curl -fsS --unix-socket /run/baremetal-runner/runner.sock http://localhost/health >/dev/null 2>&1 && ok "runner reports healthy" || warn "runner not healthy; run: journalctl -u baremetal-runner -n 50 (cgroup delegation and user namespaces are the usual causes)"
    [ "$DO_NGINX" = 1 ] && nginx -t >/dev/null 2>&1 && ask "Reload nginx now to publish the site?" n && systemctl reload nginx
  fi
fi

step "Done"
cat <<MSG
Not done by this script, and needed before the site is public (docs/production.md section 5):
  - TLS certificates and DNS for $BM_DOMAIN; confirm TRUSTED_PROXY_HOPS=1 is right behind your proxy
  - mongod authentication, bound to loopback or a private network; scheduled backups (deployment-hardening.md)
  - sudo node --import tsx scripts/runner/host-checks.mts --disposable  on a disposable copy of this host
  - npm run verify:content (toolchain versions from your distro may differ from the ones lessons were authored against)
  - an admin account: run 'npm run make-admin -- you@example.com' with the production env
Undo everything this created: sudo deploy/uninstall.sh  (every step asks first; --dry-run previews).
MSG
