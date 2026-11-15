#!/bin/sh
# Starts as root only to hand the container's own cgroup to the runner uid, then drops privileges.
# `exec` matters: cgroup v2 forbids enabling controllers on a cgroup that still has processes
# of its own, and runner-host.mts moves itself into a child cgroup first.
set -eu
cg="/sys/fs/cgroup"
if [ ! -w "$cg/cgroup.procs" ]; then
  echo "runner: $cg is not writable. Per-job cgroup limits are required in production (docs/production.md, Containers)." >&2
  exit 1
fi
chown -R 10002:10003 "$cg"
mkdir -p "$(dirname "$RUNNER_SOCKET")"
chown 10002:10003 "$(dirname "$RUNNER_SOCKET")"
chmod 0750 "$(dirname "$RUNNER_SOCKET")"
cd /opt/baremetal-runner
# uid 10002 owns the socket; the web container joins gid 10003 (baremetal-exec) to connect.
umask 0007
exec setpriv --reuid=10002 --regid=10003 --clear-groups --no-new-privs \
  node --import tsx scripts/runner-host.mts
