#!/usr/bin/env python3
"""Check the release served by the marketplace, API readiness and landing route."""

import argparse
import json
import re
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def get(url):
    request = Request(url, headers={"Cache-Control": "no-cache"})
    try:
        with urlopen(request, timeout=10) as response:
            if response.status != 200 or response.url != url:
                raise ValueError(f"Expected HTTP 200 without a redirect from {url}")
            return response.read().decode("utf-8")
    except HTTPError as error:
        with error:
            request_id = error.headers.get("X-Request-ID", "")
            detail = f"HTTP {error.code}"
            if re.fullmatch(r"[a-zA-Z0-9._/-]{1,128}", request_id):
                detail += f" (request ID {request_id})"
        raise ValueError(detail) from error


def check_landing(body):
    is_landing = 'data-page="coming-soon"' in body or "Your next restring" in body
    if not is_landing or 'id="root"' in body:
        raise ValueError("Expected the coming-soon page")


def check_marketplace(body, commit):
    if 'id="root"' not in body:
        raise ValueError("Expected the marketplace")
    if commit is None:
        return
    served = re.search(r'<meta name="restringing-release" content="([0-9a-f]{40})"', body)
    if not served:
        raise ValueError("Marketplace did not report a build commit. Check the image and its VITE_RELEASE build value.")
    if served[1] != commit:
        raise ValueError(f"Marketplace serves {served[1]}; expected {commit}")
    print(f"Marketplace serves {commit}")


def check_readiness(body):
    if json.loads(body) != {"status": "ok"}:
        raise ValueError("Preview API did not report ready")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("commit", nargs="?", help="full Git commit SHA expected on the marketplace")
    mode.add_argument("--availability-only", action="store_true", help="check the hosted routes without requiring a release SHA")
    parser.add_argument("--preview", default="https://preview.restringing.ie")
    parser.add_argument("--landing", default="https://restringing.ie")
    args = parser.parse_args()
    if args.commit is not None and not re.fullmatch(r"[0-9a-f]{40}", args.commit):
        parser.error("commit must be a full lowercase Git SHA")

    preview = args.preview.rstrip("/")
    checks = [
        ("Coming-soon page", f"{args.landing.rstrip('/')}/", check_landing),
        ("Marketplace", f"{preview}/", lambda body: check_marketplace(body, args.commit)),
        ("API readiness", f"{preview}/api/v1/ready", check_readiness),
    ]
    failed = False
    for name, url, check in checks:
        try:
            check(get(url))
        except (OSError, ValueError) as error:
            print(f"{name} failed ({url}): {error}")
            failed = True
        else:
            print(f"{name} OK ({url})")
    if failed:
        parser.exit(1)


if __name__ == "__main__":
    main()
