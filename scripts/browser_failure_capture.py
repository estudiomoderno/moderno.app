from contextlib import contextmanager
import os
from pathlib import Path
import sys

from playwright.sync_api import Error as PlaywrightError


@contextmanager
def capture_browser_failure(get_page, filename):
    try:
        yield
    except Exception:
        directory = os.environ.get("MODERNO_BROWSER_FAILURE_CAPTURE_DIR")
        if directory:
            try:
                page = get_page()
                if page is not None and not page.is_closed():
                    destination = Path(directory) / filename
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    page.screenshot(path=str(destination), timeout=2500)
            except (OSError, PlaywrightError) as error:
                print(f"Captura de diagnóstico no disponible ({type(error).__name__}).", file=sys.stderr)
        raise
