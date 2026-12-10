#!/usr/bin/env python3
"""Apply the shared ASF layout without rewriting application HTML or scripts.

Run from a checkout of asf-app, alongside a directory containing the satellite
repositories. The default invocation is a dry run; --apply writes only reviewed
HTML paths and the catalog. --hydrate can complete audit-only local snapshots
from their recorded commit without replacing any existing local file.
"""

from __future__ import annotations

import argparse
import hashlib
from html import escape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from urllib.parse import urlsplit


OWNER = "acarolmourad-commits"
VERSION = "20261209"
CSS_URL = f"https://asf.surf/asf-standard.css?v={VERSION}"
JS_URL = f"https://asf.surf/asf-standard.js?v={VERSION}"
EXCLUDED_REPOS = {"asf-app", "asf-previsao", "asf-loja", "asf-mare", "asf-swell", "asf-vento"}
EXCLUDED_PARTS = {
    "docs", "doc", "backup", "backups", "archive", "archives", "archived",
    "preview", "previews", "test", "tests", "fixtures", "node_modules", "vendor",
}
MANAGED_CSS = {"asf-site-redesign.css", "asf-standard.css"}
MANAGED_JS = {"asf-redesign.js", "asf-standard.js"}
LINK_RE = re.compile(r'''<link\b(?:[^>"']|"[^"]*"|'[^']*')*>''', re.I)
META_RE = re.compile(r'''<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>''', re.I)
BODY_RE = re.compile(r'''<body\b(?:[^>"']|"[^"]*"|'[^']*')*>''', re.I)
SCRIPT_RE = re.compile(r"<script\b(?P<attrs>[^>]*)>(?P<content>.*?)</script\s*>", re.I | re.S)
STYLE_RE = re.compile(r"<style\b(?P<attrs>[^>]*)>(?P<content>.*?)</style\s*>", re.I | re.S)


class FirstTag(HTMLParser):
    def __init__(self, tag: str):
        super().__init__(convert_charrefs=True)
        self.attrs: dict[str, str | None] = {}
        self.found = False
        self.feed(tag)

    def handle_starttag(self, tag, attrs):
        if not self.found:
            self.attrs = dict(attrs)
            self.found = True


def attrs(tag: str) -> dict[str, str | None]:
    return FirstTag(tag).attrs


def basename(url: str | None) -> str:
    return urlsplit(url or "").path.rsplit("/", 1)[-1]


def digest(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def git(repo: Path, *args: str) -> str:
    return subprocess.check_output(["git", "-C", str(repo), *args], text=True).strip()


def metadata(repo: Path) -> dict:
    for path in (repo / "metadata.json", repo.parent / f"{repo.name}-meta.json"):
        if path.exists():
            return json.loads(path.read_text(encoding="utf-8"))
    return {}


def hydrate(repo: Path) -> None:
    if (repo / ".git").exists():
        return
    recorded = metadata(repo).get("base_sha")
    with tempfile.TemporaryDirectory(prefix=f"{repo.name}-layout-") as directory:
        source = Path(directory) / "checkout"
        subprocess.run([
            "git", "clone", "--depth", "1", "--no-checkout",
            f"https://github.com/{OWNER}/{repo.name}.git", str(source),
        ], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        if recorded and git(source, "rev-parse", "HEAD") != recorded:
            subprocess.run(["git", "-C", str(source), "fetch", "--depth", "1", "origin", recorded],
                           check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        subprocess.run(["git", "-C", str(source), "checkout", "--detach", recorded or "HEAD"],
                       check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        # Existing files can contain another collaborator's reviewed patch.
        # Copy only missing paths, plus the missing .git directory itself.
        for path in source.rglob("*"):
            relative = path.relative_to(source)
            target = repo / relative
            if path.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            elif not target.exists():
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(path, target)
            elif ".git" not in relative.parts:
                # Audit materialization can add a final newline. Restore the
                # exact blob only when that is the sole byte difference.
                local_bytes, source_bytes = target.read_bytes(), path.read_bytes()
                if local_bytes != source_bytes and local_bytes.rstrip(b"\n") == source_bytes.rstrip(b"\n"):
                    target.write_bytes(source_bytes)
        if recorded:
            assert git(repo, "rev-parse", "HEAD") == recorded, f"Hydration changed the base for {repo.name}"


def exclusion(path: str) -> str | None:
    p = Path(path)
    if p.suffix.lower() not in {".html", ".htm"}:
        return "not-html"
    if any(part.lower() in EXCLUDED_PARTS or part.startswith(".") for part in p.parts):
        return "non-public-directory"
    if re.fullmatch(r"google[0-9a-z_-]+\.html", p.name, re.I):
        return "search-verification"
    if "preview" in p.stem.lower() or "archive" in p.stem.lower():
        return "preview-or-archive"
    return None


def has_refresh(text: str) -> bool:
    return any((attrs(m.group()).get("http-equiv") or "").lower() == "refresh"
               for m in META_RE.finditer(text))


def page_kind(path: str) -> str:
    name = Path(path).name.lower()
    if name == "404.html":
        return "utility"
    if name in {"index.html", "index.htm"} and not any("media-kit" in p.lower() or "mediakit" in p.lower() for p in Path(path).parts):
        return "app"
    return "document"


def inline_scripts(text: str) -> list[str]:
    return [m.group() for m in SCRIPT_RE.finditer(text) if not attrs("<script " + m.group("attrs") + ">").get("src")]


def functional_imports(text: str) -> list[str]:
    return [m.group() for m in SCRIPT_RE.finditer(text)
            if attrs("<script " + m.group("attrs") + ">").get("src")
            and basename(attrs("<script " + m.group("attrs") + ">").get("src")) not in MANAGED_JS]


def canonical_tags(text: str) -> list[str]:
    return [m.group() for m in LINK_RE.finditer(text)
            if (attrs(m.group()).get("rel") or "").lower() == "canonical"]


def set_attribute(tag: str, name: str, value: str) -> str:
    pattern = re.compile(r"(?<![\w:-])" + re.escape(name) + r'''\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)''', re.I)
    replacement = f'{name}="{escape(value, quote=True)}"'
    if pattern.search(tag):
        return pattern.sub(lambda _: replacement, tag, count=1)
    return tag[:-1].rstrip() + " " + replacement + ">"


def coverage(text: str) -> dict:
    css = [attrs(m.group()).get("href") for m in LINK_RE.finditer(text)
           if basename(attrs(m.group()).get("href")) in MANAGED_CSS]
    js = [attrs("<script " + m.group("attrs") + ">").get("src") for m in SCRIPT_RE.finditer(text)
          if basename(attrs("<script " + m.group("attrs") + ">").get("src")) in MANAGED_JS]
    body = BODY_RE.search(text)
    a = attrs(body.group()) if body else {}
    return {"css": css, "js": js, "body_class": a.get("class", ""),
            "layout": a.get("data-asf-layout"), "theme": a.get("data-asf-theme"), "app": a.get("data-asf-app")}


def remove_nodes(text: str, pattern: re.Pattern, predicate) -> str:
    """Remove selected tags, including an otherwise empty line around a tag."""
    spans = []
    for match in pattern.finditer(text):
        if not predicate(match):
            continue
        start, end = match.span()
        line_start = text.rfind("\n", 0, start) + 1
        line_end = text.find("\n", end)
        if line_end < 0:
            line_end = len(text)
        if not text[line_start:start].strip() and not text[end:line_end].strip():
            start, end = line_start, min(line_end + 1, len(text))
        spans.append((start, end))
    for start, end in reversed(spans):
        text = text[:start] + text[end:]
    return text


def old_nav_injectors(text: str) -> list[dict]:
    result = []
    for m in SCRIPT_RE.finditer(text):
        if not attrs("<script " + m.group("attrs") + ">").get("src") and "asf-sat-nav" in m.group("content"):
            result.append({"line": text.count("\n", 0, m.start()) + 1,
                           "sha256": digest(m.group()), "contains_injectNav": "injectNav" in m.group("content")})
    return result


def transform(text: str, kind: str, app: str) -> tuple[str, int]:
    before_scripts = inline_scripts(text)
    before_imports = functional_imports(text)
    before_meta = META_RE.findall(text)
    before_canonicals = canonical_tags(text)
    legacy = [m for m in STYLE_RE.finditer(text)
              if attrs("<style " + m.group("attrs") + ">").get("id") == "asf-unified-refresh-2026"]
    state = coverage(text)
    # Early return makes reruns byte-for-byte idempotent, including whitespace.
    if (state["css"] == [CSS_URL] and state["js"] == [JS_URL]
            and state["layout"] == kind and state["theme"] == VERSION and state["app"] == app
            and "asf-standard" in state["body_class"].split() and not legacy):
        return text, 0

    result = remove_nodes(text, STYLE_RE, lambda m: attrs("<style " + m.group("attrs") + ">").get("id") == "asf-unified-refresh-2026")
    result = remove_nodes(result, LINK_RE, lambda m: basename(attrs(m.group()).get("href")) in MANAGED_CSS)
    result = remove_nodes(result, SCRIPT_RE, lambda m: basename(attrs("<script " + m.group("attrs") + ">").get("src")) in MANAGED_JS)
    head = re.search(r"</head\s*>", result, re.I)
    body = BODY_RE.search(result)
    if not head or not body:
        raise ValueError("Public page has no complete head/body; manual review required")
    imports = f'<link rel="stylesheet" href="{CSS_URL}">\n<script src="{JS_URL}" defer></script>\n'
    result = result[:head.start()] + ("" if result[:head.start()].endswith("\n") else "\n") + imports + result[head.start():]
    body = BODY_RE.search(result)
    body_tag = body.group()
    classes = (attrs(body_tag).get("class") or "").split()
    if "asf-standard" not in classes:
        classes.append("asf-standard")
    body_tag = set_attribute(body_tag, "class", " ".join(classes))
    body_tag = set_attribute(body_tag, "data-asf-layout", kind)
    body_tag = set_attribute(body_tag, "data-asf-theme", VERSION)
    body_tag = set_attribute(body_tag, "data-asf-app", app)
    result = result[:body.start()] + body_tag + result[body.end():]

    assert inline_scripts(result) == before_scripts, "An inline functional or structured-data script changed"
    assert functional_imports(result) == before_imports, "A functional script import changed"
    assert META_RE.findall(result) == before_meta, "A meta tag changed"
    assert canonical_tags(result) == before_canonicals, "A canonical link changed"
    expected = coverage(result)
    assert expected["css"] == [CSS_URL] and expected["js"] == [JS_URL], "Shared assets are missing or duplicated"
    assert transform(result, kind, app)[0] == result, "Transform is not idempotent"
    return result, len(legacy)


def run(args) -> dict:
    repos_root = args.repos_root.resolve()
    catalog = {"schema_version": 1, "theme_version": VERSION, "assets": {"css": CSS_URL, "js": JS_URL},
               "scope": "public HTML in active ASF satellite repositories", "excluded_repositories": [], "repositories": []}
    totals = {"repositories": 0, "pages": 0, "changed_pages": 0, "written_pages": 0,
              "legacy_styles_removed": 0, "pages_with_old_nav_injectors": 0}
    for repo in sorted(repos_root.glob("asf-*")):
        if not repo.is_dir():
            continue
        info = metadata(repo)
        if repo.name in EXCLUDED_REPOS or "preview" in repo.name or info.get("archived"):
            catalog["excluded_repositories"].append({"repo": repo.name, "reason": "separate approved layout, redirect, archive or preview"})
            continue
        if not (repo / ".git").exists():
            if not args.hydrate:
                raise ValueError(f"{repo.name} has no Git baseline; use --hydrate")
            hydrate(repo)
        base_sha = git(repo, "rev-parse", "HEAD")
        entry = {"repo": repo.name, "repository": f"{OWNER}/{repo.name}", "base_sha": base_sha,
                 "tree_sha": git(repo, "rev-parse", "HEAD^{tree}"),
                 "cname": (repo / "CNAME").read_text(encoding="utf-8").strip() if (repo / "CNAME").exists() else None,
                 "changed_paths": [], "pages": [], "excluded_paths": []}
        tracked = subprocess.check_output(["git", "-C", str(repo), "ls-files", "-z"], text=True).split("\0")
        for path in sorted(filter(None, tracked)):
            reason = exclusion(path)
            if reason:
                if path.lower().endswith((".html", ".htm")):
                    entry["excluded_paths"].append({"path": path, "reason": reason})
                continue
            current = (repo / path).read_text(encoding="utf-8")
            if has_refresh(current):
                entry["excluded_paths"].append({"path": path, "reason": "meta-refresh redirect"})
                continue
            kind = page_kind(path)
            baseline = subprocess.check_output(["git", "-C", str(repo), "show", f"HEAD:{path}"], text=True)
            result, removed = transform(current, kind, repo.name.removeprefix("asf-"))
            baseline_removed = sum(attrs("<style " + m.group("attrs") + ">").get("id") == "asf-unified-refresh-2026" for m in STYLE_RE.finditer(baseline))
            page = {"path": path, "kind": kind, "changed": result != baseline,
                    "blob_before": git(repo, "rev-parse", f"HEAD:{path}"),
                    "sha256_before": digest(baseline), "sha256_after": digest(result),
                    "coverage_before": coverage(baseline), "coverage_after": coverage(result),
                    "legacy_styles_removed": baseline_removed,
                    "inline_scripts_preserved": inline_scripts(baseline) == inline_scripts(result),
                    "functional_imports_preserved": functional_imports(baseline) == functional_imports(result),
                    "old_nav_injectors": old_nav_injectors(result)}
            entry["pages"].append(page)
            totals["pages"] += 1
            totals["legacy_styles_removed"] += baseline_removed
            totals["pages_with_old_nav_injectors"] += bool(page["old_nav_injectors"])
            if page["changed"]:
                entry["changed_paths"].append(path)
                totals["changed_pages"] += 1
            if result != current and args.apply:
                (repo / path).write_text(result, encoding="utf-8")
                totals["written_pages"] += 1
        if entry["pages"]:
            catalog["repositories"].append(entry)
            totals["repositories"] += 1
        if args.apply:
            subprocess.run(["git", "-C", str(repo), "diff", "--check"], check=True)
    catalog["totals"] = {key: value for key, value in totals.items() if key != "written_pages"}
    if args.apply:
        args.manifest.parent.mkdir(parents=True, exist_ok=True)
        args.manifest.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {**totals, "manifest": str(args.manifest), "mode": "apply" if args.apply else "dry-run"}


def main():
    hub = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repos-root", type=Path, default=hub.parent / "repos")
    parser.add_argument("--manifest", type=Path, default=hub / "tests" / "asf-standard-catalog.json")
    parser.add_argument("--apply", action="store_true", help="Write HTML changes and the coverage catalog")
    parser.add_argument("--hydrate", action="store_true", help="Complete audit snapshots from their recorded Git commit")
    args = parser.parse_args()
    print(json.dumps(run(args), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
