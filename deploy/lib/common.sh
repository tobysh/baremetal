#!/usr/bin/env bash
# Shared helpers for deploy/prod.sh and deploy/uninstall.sh. Sourced, not executed.
# shellcheck shell=bash

BM_STATE_DIR="${BM_STATE_DIR:-/var/lib/baremetal-setup}"
BM_MANIFEST="$BM_STATE_DIR/manifest"
DRY_RUN="${DRY_RUN:-0}"
ASSUME_YES="${ASSUME_YES:-0}"

if [ -t 1 ]; then C_B=$'\e[1m'; C_R=$'\e[31m'; C_G=$'\e[32m'; C_Y=$'\e[33m'; C_0=$'\e[0m'; else C_B=; C_R=; C_G=; C_Y=; C_0=; fi
say()  { printf '%s\n' "$*"; }
step() { printf '\n%s==>%s %s%s%s\n' "$C_B" "$C_0" "$C_B" "$*" "$C_0"; }
ok()   { printf '%s ok%s  %s\n' "$C_G" "$C_0" "$*"; }
warn() { printf '%swarn%s %s\n' "$C_Y" "$C_0" "$*" >&2; }
die()  { printf '%serror%s %s\n' "$C_R" "$C_0" "$*" >&2; exit 1; }

# act "description" cmd args...  -> runs, or just prints under --dry-run.
act() {
  local desc=$1; shift
  if [ "$DRY_RUN" = 1 ]; then printf '[dry-run] %s\n' "$desc"; return 0; fi
  "$@"
}

need_tty() { [ -t 0 ] || die "This needs an interactive terminal (prompts cannot be answered from a pipe)."; }

# ask "question" [y|n]   -> exit 0 for yes. With --yes, only a default of y is accepted.
ask() {
  local q=$1 def=${2:-n} hint ans
  if [ "$def" = y ]; then hint="[Y/n]"; else hint="[y/N]"; fi
  if [ "$ASSUME_YES" = 1 ]; then [ "$def" = y ]; return; fi
  need_tty
  while :; do
    read -r -p "$q $hint " ans || die "No answer."
    case "${ans:-$def}" in [Yy]|[Yy][Ee][Ss]) return 0 ;; [Nn]|[Nn][Oo]) return 1 ;; esac
  done
}

# ask_typed "prompt" EXPECTED  -> exit 0 only if the user types EXPECTED exactly.
ask_typed() {
  local prompt=$1 expect=$2 ans
  need_tty
  read -r -p "$prompt (type '$expect' to confirm): " ans || return 1
  [ "$ans" = "$expect" ]
}

# ask_value VAR "prompt" [default] [secret]   -> uses $VAR if already set in the environment.
ask_value() {
  local var=$1 prompt=$2 def=${3:-} secret=${4:-} val
  if [ -n "${!var:-}" ]; then return 0; fi
  if [ "$ASSUME_YES" = 1 ]; then printf -v "$var" '%s' "$def"; return 0; fi
  need_tty
  if [ "$secret" = secret ]; then read -r -s -p "$prompt: " val; echo; else read -r -p "$prompt${def:+ [$def]}: " val; fi
  printf -v "$var" '%s' "${val:-$def}"
}

# ---------- platform ----------
detect_platform() {
  [ "$(uname -s)" = Linux ] || die "Only Linux with systemd is supported (found $(uname -s)). On macOS or BSD run the app with Docker or a Linux VM: the runner needs bubblewrap, cgroup v2 and systemd (docs/production.md)."
  [ -d /run/systemd/system ] || die "systemd is not the running init system (Alpine, Void, Gentoo+OpenRC...). The reference deployment uses systemd units; see docs/production.md to adapt."
  if   command -v apt-get >/dev/null; then PM=apt
  elif command -v dnf     >/dev/null; then PM=dnf
  elif command -v zypper  >/dev/null; then PM=zypper
  elif command -v pacman  >/dev/null; then PM=pacman
  else die "No supported package manager (apt, dnf, zypper, pacman). Install the dependencies yourself and re-run with --no-packages."; fi
  # shellcheck disable=SC1091
  . /etc/os-release 2>/dev/null || true
  OS_NAME="${PRETTY_NAME:-Linux}"
}

pm_list_installed() {
  case $PM in
    apt)    dpkg-query -W -f='${Package}\n' | sort -u ;;
    dnf|zypper) rpm -qa --qf '%{NAME}\n' | sort -u ;;
    pacman) pacman -Qq | sort -u ;;
  esac
}
pm_is_installed() {
  case $PM in
    apt)    dpkg-query -W -f='${Status}' "$1" 2>/dev/null | grep -q 'install ok installed' ;;
    dnf|zypper) rpm -q "$1" >/dev/null 2>&1 ;;
    pacman) pacman -Q "$1" >/dev/null 2>&1 ;;
  esac
}
pm_refresh_done=0
pm_install() {
  case $PM in
    apt)    [ "$pm_refresh_done" = 1 ] || { apt-get update; pm_refresh_done=1; }
            DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends "$@" ;;
    dnf)    dnf install -y "$@" ;;
    zypper) zypper --non-interactive install --no-recommends "$@" ;;
    pacman) pacman -S --needed --noconfirm "$@" ;;
  esac
}
# Remove ONE package without cascading to its dependents or sweeping up other orphans.
pm_remove() {
  case $PM in
    apt)    DEBIAN_FRONTEND=noninteractive apt-get remove -y "$1" ;;
    dnf)    dnf remove -y --setopt=clean_requirements_on_remove=0 "$1" ;;
    zypper) zypper --non-interactive remove "$1" ;;
    pacman) pacman -R --noconfirm "$1" ;;
  esac
}
# Installed packages that depend on $1 (one per line).
pm_rdeps() {
  case $PM in
    apt)    apt-cache rdepends --installed "$1" 2>/dev/null | tail -n +3 | tr -d ' |' | grep -v '^$' || true ;;
    dnf|zypper) rpm -q --whatrequires "$1" 2>/dev/null | grep -v 'no package' | sed 's/-[0-9].*//' || true ;;
    pacman) pacman -Qi "$1" 2>/dev/null | awk -F': *' '/^Required By/{print $2}' | tr ' ' '\n' | grep -v -e '^None$' -e '^$' || true ;;
  esac
}

# ---------- manifest ----------
# Lines are TAB separated: TYPE <TAB> key <TAB> extra...
# Types: PKG name explicit|dep | USER name | GROUP name | DIR path | FILE path sha256 backup|-
#        UNIT name | MONGOUSER user db | MONGODB db
recorded() { [ -f "$BM_MANIFEST" ] && awk -F'\t' -v t="$1" -v k="$2" '$1==t && $2==k {f=1} END{exit !f}' "$BM_MANIFEST"; }
manifest_field() { awk -F'\t' -v t="$1" -v k="$2" -v n="$3" '$1==t && $2==k {print $n; exit}' "$BM_MANIFEST"; }
record() {
  [ "$DRY_RUN" = 1 ] && return 0
  install -d -m 0700 "$BM_STATE_DIR"
  local t=$1 k=$2; shift 2
  if [ -f "$BM_MANIFEST" ]; then
    awk -F'\t' -v t="$t" -v k="$k" '!($1==t && $2==k)' "$BM_MANIFEST" > "$BM_MANIFEST.tmp" && mv "$BM_MANIFEST.tmp" "$BM_MANIFEST"
  fi
  { printf '%s\t%s' "$t" "$k"; for f in "$@"; do printf '\t%s' "$f"; done; printf '\n'; } >> "$BM_MANIFEST"
  chmod 0600 "$BM_MANIFEST"
}

# Paths this tooling may ever delete. Guards against a corrupted or edited manifest.
safe_path() {
  case "$1" in
    /opt/baremetal-*|/etc/baremetal|/etc/baremetal/*|/etc/systemd/system/baremetal-*|/var/lib/baremetal-setup) ;;
    /etc/nginx/sites-available/baremetal.conf|/etc/nginx/sites-enabled/baremetal.conf|/etc/nginx/conf.d/baremetal.conf) ;;
    *) return 1 ;;
  esac
  case "$1" in *..*) return 1 ;; esac
}

sha_of() { sha256sum "$1" | cut -d' ' -f1; }

# EnvironmentFile values are literal double-quoted strings, never shell source.
# Reject line breaks so user input cannot create another assignment.
env_assignment() {
  local key=$1 value=$2
  [[ "$key" =~ ^[A-Z_][A-Z0-9_]*$ ]] || die "Invalid environment variable name."
  case "$value" in *$'\n'*|*$'\r'*) die "Environment values must not contain line breaks." ;; esac
  value=${value//\\/\\\\}
  value=${value//\"/\\\"}
  printf '%s="%s"\n' "$key" "$value"
}
