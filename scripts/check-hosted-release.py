#!/usr/bin/env python3
"""Check the release served by the marketplace, API readiness and landing route."""

import argparse
import json
import re
from urllib.request import Request, urlopen


def get(url):
    request = Request(url, headers={"Cache-Control": "no-cache"})
    with urlopen(request, timeout=10) as response:
        if response.status != 200 or response.url != url:
            raise ValueError(f"Expected HTTP 200 without a redirect from {url}")
        return response.read().decode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("commit", help="full Git commit SHA expected on the marketplace")
    parser.add_argument("--preview", default="https://preview.restringing.ie")
    parser.add_argument("--landing", default="https://restringing.ie")
    args = parser.parse_args()
    if not re.fullmatch(r"[0-9a-f]{40}", args.commit):
        parser.error("commit must be a full lowercase Git SHA")

    try:
        landing = get(f"{args.landing.rstrip('/')}/")
        if "Your next restring" not in landing or 'id="root"' in landing:
            raise ValueError("Landing domain did not serve the coming-soon page")
        print("Coming-soon page is reachable")

        preview = args.preview.rstrip("/")
        page = get(f"{preview}/")
        if 'id="root"' not in page:
            raise ValueError("Preview domain did not serve the marketplace")
        readiness = json.loads(get(f"{preview}/api/v1/ready"))
        if readiness != {"status": "ok"}:
            raise ValueError("Preview API did not report ready")
        print("Marketplace is reachable and API is ready")

        served = re.search(r'<meta name="restringing-release" content="([0-9a-f]{40})"', page)
        if not served:
            raise ValueError("Marketplace did not report a build commit. Check the image and its VITE_RELEASE build value.")
        if served[1] != args.commit:
            raise ValueError(f"Marketplace serves {served[1]}; expected {args.commit}")
        print(f"Marketplace serves {args.commit}")
    except (OSError, ValueError) as error:
        parser.exit(1, f"Release check failed: {error}\n")


if __name__ == "__main__":
    main()
