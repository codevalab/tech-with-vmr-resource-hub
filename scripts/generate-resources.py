#!/usr/bin/env python3
"""Generate a safe JSON index of files stored below the resources directory."""

from __future__ import annotations

import argparse
import json
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote



SUPPORTED_EXTENSIONS = {
    ".pdf",
    ".zip",
    ".txt",
    ".md",
    ".yaml",
    ".yml",
    ".json",
    ".sh",
    ".bash",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".gif",
    ".svg",
}


def _is_hidden(path: Path) -> bool:
    return any(part.startswith(".") for part in path.parts)


def _relative_to_root(path: Path, root: Path) -> Path | None:
    try:
        return path.resolve(strict=True).relative_to(root.resolve(strict=True))
    except (OSError, ValueError):
        return None


def _git_last_updated(project_root: Path, relative_path: Path) -> str | None:
    try:
        result = subprocess.run(
            ["git", "-C", str(project_root), "log", "-1", "--format=%cI", "--", relative_path.as_posix()],
            check=False,
            capture_output=True,
            text=True,
            timeout=5,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if result.returncode != 0 or not result.stdout.strip():
        return None
    try:
        return datetime.fromisoformat(result.stdout.strip().replace("Z", "+00:00")).astimezone(timezone.utc).date().isoformat()
    except ValueError:
        return None


def _last_updated(file_path: Path, project_root: Path, relative_path: Path) -> str:
    try:
        git_path = file_path.resolve(strict=True).relative_to(project_root).as_posix()
    except (OSError, ValueError):
        git_path = relative_path.as_posix()
    committed = _git_last_updated(project_root, Path(git_path))
    if committed:
        return committed
    modified = datetime.fromtimestamp(file_path.stat().st_mtime, timezone.utc)
    return modified.date().isoformat()


def discover_resources(resources_dir: Path, project_root: Path | None = None) -> list[dict[str, object]]:
    """Return supported, non-hidden files safely contained within resources_dir."""
    root = resources_dir.resolve(strict=True)
    project = (project_root or root.parent).resolve()
    discovered: list[dict[str, object]] = []

    for current_dir, directories, filenames in os.walk(root, followlinks=False):
        current_path = Path(current_dir)
        directories[:] = sorted(
            name for name in directories
            if not name.startswith(".") and not (current_path / name).is_symlink()
        )
        for filename in sorted(filenames):
            file_path = current_path / filename
            if _is_hidden(file_path.relative_to(root)) or file_path.is_symlink():
                continue
            extension = file_path.suffix.lower()
            if extension not in SUPPORTED_EXTENSIONS or not file_path.is_file():
                continue

            relative_path = _relative_to_root(file_path, root)
            if relative_path is None or not relative_path.parts:
                continue
            url = "resources/" + "/".join(quote(part, safe="-._~") for part in relative_path.parts)
            if not url.startswith("resources/") or ".." in relative_path.parts:
                continue

            stat = file_path.stat()
            discovered.append(
                {
                    "title": file_path.stem,
                    "category": relative_path.parent.name,
                    "extension": extension.lstrip("."),
                    "url": url,
                    "size": stat.st_size,
                    "lastUpdated": _last_updated(file_path, project, relative_path),
                }
            )

    return sorted(
        discovered,
        key=lambda item: (-int(str(item["lastUpdated"]).replace("-", "")), str(item["title"]).casefold()),
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--resources-dir", type=Path, default=Path("resources"), help="Directory to scan (default: resources)")
    parser.add_argument("--output", type=Path, default=Path("resources.json"), help="Output JSON path (default: resources.json)")
    args = parser.parse_args()

    resources_dir = args.resources_dir.resolve(strict=True)
    project_root = Path.cwd().resolve()
    resources = discover_resources(resources_dir, project_root)
    output = args.output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(resources, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Indexed {len(resources)} resource(s) from {resources_dir} into {output}.")


if __name__ == "__main__":
    main()
