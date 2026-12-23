#!/usr/bin/env python3
import json
import tomllib
from collections.abc import Iterator
from hashlib import sha256
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UNHASHED = {"SHA256SUMS", "image.toml"}


def load_image(directory: Path) -> dict:
    return {
        "id": directory.name,
        **tomllib.loads((directory / "image.toml").read_text()),
    }


def hash_files(*directories: str) -> Iterator[str]:
    for directory in directories:
        for path in sorted((ROOT / directory).rglob("*")):
            if path.is_file() and path.name not in UNHASHED and path.name[0] != ".":
                digest = sha256(path.read_bytes()).hexdigest()
                yield f"{digest} {path.relative_to(ROOT)}"


def hash_language(image: dict) -> Iterator[str]:
    yield from hash_files(f"languages/{image['id']}")
    if "extends" in image:
        yield from hash_language(images[image["extends"]])


def inputs(image: dict) -> Iterator[str]:
    yield from hash_files("mkfs")
    if image["id"] == "base":
        yield from hash_files("base", "debian")
        return

    # only hash the package names. Debian guarantees upgrading the base layer
    # packages is safe within releases.
    for package in (ROOT / "base/packages.txt").read_text().splitlines():
        yield package.split("=")[0]
    yield from hash_language(image)


directories = [ROOT / "base", *sorted((ROOT / "languages").iterdir())]
images = {path.name: load_image(path) for path in directories if path.is_dir()}

for image in images.values():
    digest = sha256("\n".join(inputs(image)).encode()).hexdigest()[:16]
    image["file"] = f"{image['id']}-{image['version']}-{digest}.bin"

languages = tomllib.loads((ROOT / "languages.toml").read_text())["languages"]

print(json.dumps({"images": list(images.values()), "languages": languages}, indent=2))
