"""Exercise real uninstall prompts on a PTY, using a temporary manifest and dry-run only."""
import os
from pathlib import Path
import pty
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
with tempfile.TemporaryDirectory(prefix="baremetal-uninstall-test-") as directory:
    fixture = Path(directory)
    (fixture / "lib").mkdir()
    shutil.copyfile(ROOT / "deploy/uninstall.sh", fixture / "uninstall.sh")
    # Replace host discovery and package inspection; retain the real prompt and removal logic.
    common = (ROOT / "deploy/lib/common.sh").read_text()
    common += '''
detect_platform() { PM=apt; }
safe_path() { [[ "$1" == "$BM_STATE_DIR/fixture" ]]; }
pm_is_installed() { return 0; }
pm_rdeps() { return 0; }
'''
    (fixture / "lib/common.sh").write_text(common)
    (fixture / "fixture").write_text("must survive")
    digest = subprocess.check_output(["sha256sum", str(fixture / "fixture")], text=True).split()[0]
    (fixture / "manifest").write_text(
        f"FILE\t{fixture}/fixture\t{digest}\t-\nPKG\tharmless-fixture\texplicit\n"
    )
    (fixture / "bin").mkdir()
    for name, body in {"column": 'cat "${@: -1}"', "systemctl": "exit 0"}.items():
        stub = fixture / "bin" / name
        stub.write_text(f"#!/bin/bash\n{body}\n")
        stub.chmod(0o755)
    master, slave = pty.openpty()
    try:
        env = {**os.environ, "BM_STATE_DIR": str(fixture), "ASSUME_YES": "0",
               "PATH": f"{fixture}/bin:{os.environ['PATH']}"}
        process = subprocess.Popen(["bash", str(fixture / "uninstall.sh"), "--dry-run"],
                                   stdin=slave, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                   text=True, env=env)
        os.write(master, b"n\nn\n")
        output, _ = process.communicate(timeout=10)
    finally:
        os.close(master)
        os.close(slave)
    assert process.returncode == 0, output
    assert "Finishing" in output, output
    assert "kept: package harmless-fixture" in output, output
    assert "kept: " + str(fixture / "fixture") in output, output
    assert (fixture / "fixture").read_text() == "must survive"
print("Uninstall preserves prompt input and continues after empty package usage checks.")
