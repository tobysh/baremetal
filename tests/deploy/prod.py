"""Installer preflight and EnvironmentFile regressions; all host mutations are stubbed."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
with tempfile.TemporaryDirectory(prefix="baremetal-prod-test-") as directory:
    fixture = Path(directory)
    shutil.copytree(ROOT / "deploy", fixture / "deploy")
    (fixture / "content").mkdir()
    (fixture / "package.json").write_text("{}")
    common = fixture / "deploy/lib/common.sh"
    with common.open("a") as stream:
        stream.write('\ndetect_platform() { PM=apt; OS_NAME=fixture; }\n')
    (fixture / "bin").mkdir()
    for name, body in {"stat": "echo cgroup2fs", "id": "echo 0", "git": "echo ' M dirty'"}.items():
        stub = fixture / "bin" / name
        stub.write_text(f"#!/bin/bash\n{body}\n")
        stub.chmod(0o755)
    env = {**os.environ, "PATH": f"{fixture}/bin:{os.environ['PATH']}",
           "BM_STATE_DIR": str(fixture / "state"), "DRY_RUN": "0", "ASSUME_YES": "0",
           "BM_SITE_URL": "https://example.test", "BM_LEGAL_ENTITY_NAME": "Test Ltd",
           "BM_LEGAL_ADDRESS": "1 Test Street", "BM_LEGAL_CONTACT_EMAIL": "test@example.test",
           "BM_EMAIL_FROM": 'Test <test@example.test>', "BM_SMTP_URL": "smtp://example.test",
           "BM_MONGO_MODE": "2", "BM_MONGODB_URI": "mongodb://example.test/baremetal",
           "SUDO_USER": "root"}
    args = ["bash", str(fixture / "deploy/prod.sh"), "--yes", "--no-packages", "--no-nginx"]
    dirty = subprocess.run(args, env=env, capture_output=True, text=True, timeout=10)
    assert dirty.returncode != 0, dirty.stdout
    assert "Commit or stash" in dirty.stderr, dirty.stderr
    assert "Configuration" not in dirty.stdout, dirty.stdout
    (fixture / "bin/git").write_text("#!/bin/bash\nexit 128\n")
    unreadable = subprocess.run(args, env=env, capture_output=True, text=True, timeout=10)
    assert unreadable.returncode != 0 and "committed Git checkout" in unreadable.stderr, unreadable.stderr
    assert "Configuration" not in unreadable.stdout, unreadable.stdout
    dry_run = subprocess.run([*args, "--dry-run"], env=env, capture_output=True, text=True, timeout=10)
    assert dry_run.returncode == 0, dry_run.stdout + dry_run.stderr
    assert "Done" in dry_run.stdout, dry_run.stdout
    assert not (fixture / "state").exists(), "dry-run created installer state"
    invalid = subprocess.run([*args, "--dry-run"], env={**env, "BM_SMTP_URL": "smtp://test\nAUTH_SECRET=injected"},
                             capture_output=True, text=True, timeout=10)
    assert invalid.returncode != 0 and "line breaks" in invalid.stderr, invalid.stdout + invalid.stderr
    assert "System users" not in invalid.stdout, invalid.stdout

    # Check escaping independently with values supplied as arguments (never shell interpolation).
    value = 'Space # dollar$ quote" slash\\ end'
    assignment = subprocess.run(["bash", "-c", '. "$1"; env_assignment SMTP_URL "$2"', "test", str(common), value],
                                capture_output=True, text=True, check=True).stdout
    assert assignment == 'SMTP_URL="Space # dollar$ quote\\" slash\\\\ end"\n', assignment
    for invalid in ["line\nbreak", "line\rbreak"]:
        rejected = subprocess.run(["bash", "-c", '. "$1"; env_assignment SMTP_URL "$2"', "test", str(common), invalid],
                                  capture_output=True, text=True)
        assert rejected.returncode != 0 and not rejected.stdout, rejected
print("Installer rejects dirty releases before mutation; dry-run succeeds; environment values are quoted safely.")
