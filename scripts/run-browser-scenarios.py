"""Run isolated browser scenarios through the installed Playwright CLI session."""
import pathlib
import re
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parents[1]
cli = pathlib.Path.home() / '.codex/skills/playwright/scripts/playwright_cli.sh'
for name in sys.argv[1:]:
    scenario = root / 'tests' / name
    code = re.sub(r'^.*?export default\s+', '', scenario.read_text(), count=1, flags=re.S).strip().rstrip(';')
    print(f'Running {scenario.name}', flush=True)
    result = subprocess.run([str(cli), '-s=spatial-stack', 'run-code', code], cwd=root, capture_output=True, text=True)
    print(result.stdout.split('### Ran Playwright code')[0], flush=True)
    if result.stderr:
        print(result.stderr, file=sys.stderr, flush=True)
    if result.returncode or '### Error' in result.stdout:
        raise SystemExit(result.returncode or 1)
