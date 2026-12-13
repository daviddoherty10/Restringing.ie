#!/usr/bin/env python3
"""Verify the current and fallback web/API image pairs in GHCR."""

import argparse
import json
import re
import subprocess


def verify_image(metadata, revision, arch):
    digest = metadata["manifest"]["digest"]
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
        raise ValueError("invalid registry digest")

    image = metadata["image"]
    platform = f'{image["os"]}/{image["architecture"]}'
    if platform != f"linux/{arch}":
        raise ValueError(f"expected linux/{arch}, found {platform}")

    if image["config"]["Labels"]["org.opencontainers.image.revision"] != revision:
        raise ValueError(f"image revision label does not match {revision}")

    return digest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("current", help="full Git SHA for the current release")
    parser.add_argument("fallback", help="full Git SHA for the fallback release")
    parser.add_argument("--arch", required=True, choices=["amd64", "arm64"], help="host architecture")
    args = parser.parse_args()
    if not all(re.fullmatch(r"[0-9a-f]{40}", sha) for sha in (args.current, args.fallback)):
        parser.error("release revisions must be full lowercase Git SHAs")
    if args.current == args.fallback:
        parser.error("the current and fallback releases must be different")

    for label, revision in (("current", args.current), ("fallback", args.fallback)):
        for service in ("web", "api"):
            repository = f"ghcr.io/daviddoherty10/restringing-ie-{service}"
            ref = f"{repository}:{revision}-{args.arch}"
            try:
                raw = subprocess.check_output(
                    ["docker", "buildx", "imagetools", "inspect", "--format", "{{json .}}", ref],
                    text=True,
                    timeout=45,
                )
                digest = verify_image(json.loads(raw), revision, args.arch)
            except (OSError, subprocess.SubprocessError, KeyError, TypeError, ValueError) as error:
                parser.exit(1, f"{label} {ref}: {error}\n")
            print(f"{label} {service} ({revision}): {repository}@{digest}")


if __name__ == "__main__":
    main()
