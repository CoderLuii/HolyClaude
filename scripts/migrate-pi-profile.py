#!/usr/bin/env python3
"""Copy a stopped Pi profile, migrating only documented Azure references."""
import argparse
import ctypes
import json
import os
import shutil
import stat
import tempfile
from pathlib import Path

OLD = "azure-openai-responses"
NEW = "azure"


def unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate JSON key")
        result[key] = value
    return result


def load(raw):
    return json.loads(raw, object_pairs_hook=unique)


def renamed(key):
    if key == OLD or key.startswith(OLD + "/"):
        return NEW + key[len(OLD):]
    return key


def rename_keys(mapping, patterns=False):
    for key in list(mapping):
        target = renamed(key) if patterns else (NEW if key == OLD else key)
        if target == key:
            continue
        if target in mapping:
            raise ValueError("Azure key collision requires manual review")
        mapping[target] = mapping.pop(key)


def update_settings(data):
    if data.get("packages") or data.get("extensions"):
        raise ValueError("configured packages or extensions require manual review")
    if data.get("defaultProvider") == OLD:
        data["defaultProvider"] = NEW
    if "enabledModels" in data:
        models = data["enabledModels"]
        if not isinstance(models, list):
            raise ValueError("invalid enabledModels list")
        converted = [renamed(key) for key in models]
        if len(set(converted)) != len(set(models)):
            raise ValueError("enabledModels collision")
        data["enabledModels"] = converted
    rename_keys(data.get("modelThinkingLevels", {}), patterns=True)
    rename_keys(data.get("compaction", {}).get("modelOverrides", {}), patterns=True)


def converted(relative, raw, seen):
    if relative.parts[0] == "sessions" and relative.suffix == ".jsonl":
        output = []
        for index, line in enumerate(raw.splitlines(keepends=True)):
            row = load(line)
            if index == 0 and row.get("type") != "session":
                raise ValueError("session header missing")
            if row.get("type") == "session" and row.get("version") != 3:
                raise ValueError("unsupported session version")
            owner = None
            if row.get("type") in {"model_change", "usage"}:
                owner = row
            elif row.get("type") == "message" and row.get("message", {}).get("role") == "assistant":
                owner = row["message"]
            if owner:
                seen.add(owner.get("provider"))
            if owner and owner.get("provider") == OLD:
                owner["provider"] = NEW
                ending = line[len(line.rstrip(b"\r\n")):]
                line = json.dumps(row, ensure_ascii=False).encode() + ending
            output.append(line)
        if not output:
            raise ValueError("empty session")
        return b"".join(output)
    name = relative.as_posix()
    if name not in {"auth.json", "models.json", "settings.json"}:
        return raw
    data = load(raw)
    if not isinstance(data, dict):
        raise ValueError("invalid profile JSON structure")
    original = json.dumps(data)
    if name == "settings.json":
        seen.add(data.get("defaultProvider"))
        for key in [*data.get("enabledModels", []), *data.get("modelThinkingLevels", {}),
                    *data.get("compaction", {}).get("modelOverrides", {})]:
            seen.add(key.split("/", 1)[0])
        update_settings(data)
    elif name == "auth.json":
        seen.update(data)
        rename_keys(data)
    else:
        seen.update(data.get("providers", {}))
        rename_keys(data.get("providers", {}))
    if original == json.dumps(data):
        return raw
    return (json.dumps(data, indent=2, ensure_ascii=False) + "\n").encode()


def publish(staging, dest):
    if os.name == "nt":
        os.rename(staging, dest)
        return
    libc = ctypes.CDLL(None, use_errno=True)
    if not hasattr(libc, "renameat2"):
        raise ValueError("atomic no-overwrite publication unavailable")
    if libc.renameat2(-100, os.fsencode(staging), -100, os.fsencode(dest), 1):
        raise OSError(ctypes.get_errno(), "cannot publish new destination")


def inspect_profile(source):
    changes = {}
    seen = set()
    for root, dirs, files in os.walk(source, onerror=raise_error):
        for name in dirs + files:
            path = Path(root, name)
            relative = path.relative_to(source)
            info = path.lstat()
            regular = stat.S_ISREG(info.st_mode)
            reparse = getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
            if reparse or not (regular or stat.S_ISDIR(info.st_mode)):
                raise ValueError("links and special files require manual review")
            if relative.parts[0] == "extensions" and len(relative.parts) > 1:
                raise ValueError("installed extensions require manual provider and API review")
            config = relative.as_posix() in {"auth.json", "models.json", "settings.json"}
            session = relative.parts[0] == "sessions" and relative.suffix == ".jsonl"
            if regular and (config or session):
                raw = path.read_bytes()
                updated = converted(relative, raw, seen)
                if updated != raw:
                    changes[relative] = updated
    if OLD in seen and NEW in seen:
        raise ValueError("profile mixes legacy and current Azure identities; manual review required")
    return changes


def migrate(source, dest, apply):
    if source.is_symlink() or dest.is_symlink():
        raise ValueError("symlink profile paths require manual review")
    source = source.resolve(strict=True)
    dest = dest.parent.resolve(strict=True) / dest.name
    if not source.is_dir() or dest.exists() or dest.is_relative_to(source):
        raise ValueError("choose a new destination outside the source profile")
    changes = inspect_profile(source)
    if apply:
        with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
            staging = Path(temp, "profile")
            shutil.copytree(source, staging, symlinks=True)
            # Validate the private copy before writing, including any links introduced during copying.
            changes = inspect_profile(staging)
            for relative, content in changes.items():
                (staging / relative).write_bytes(content)
            publish(staging, dest)
    print(f"{'Copied' if apply else 'Dry run validated'} profile with {len(changes)} changed files")


def raise_error(error):
    raise error


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    try:
        migrate(args.source, args.destination, args.apply)
    except (ValueError, OSError, TypeError, AttributeError, KeyError) as error:
        parser.exit(1, f"Migration stopped ({type(error).__name__}): " +
                    (str(error) if type(error) is ValueError else "check profile structure and filesystem access") + "\n")
