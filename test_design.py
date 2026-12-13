from pathlib import Path
import re


PAGES = ("index.html", "gallery.html")
REQUIRED_TOKENS = (
    "--ink",
    "--paper",
    "--paper-strong",
    "--rule",
    "--muted",
    "--debonair",
    "--sea-salt",
    "--accessible-beige",
    "--greek-villa",
    "--mahogany",
)
REQUIRED_COMPONENTS = (
    ".masthead",
    ".text-link",
    ".media-record",
    ".detail-grid",
    ".gallery-grid",
    ".viewer-controls",
)


def parse_css_rules(css: str) -> list[tuple[list[str], dict[str, str]]]:
    """Extract normalized (selector-list, declarations) pairs, ignoring comments and @-wrappers."""
    cleaned = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    rules: list[tuple[list[str], dict[str, str]]] = []
    i, n = 0, len(cleaned)
    while i < n:
        brace = cleaned.find("{", i)
        if brace == -1:
            break
        prelude = cleaned[i:brace].strip()
        depth, j = 1, brace + 1
        while j < n and depth > 0:
            if cleaned[j] == "{":
                depth += 1
            elif cleaned[j] == "}":
                depth -= 1
            j += 1
        body = cleaned[brace + 1 : j - 1]
        if prelude.startswith("@"):
            if prelude.startswith(("@media", "@supports", "@layer")):
                rules.extend(parse_css_rules(body))
        else:
            selectors = [" ".join(sel.split()) for sel in prelude.split(",") if sel.strip()]
            decls: dict[str, str] = {}
            for part in body.split(";"):
                if ":" in part:
                    prop, val = part.split(":", 1)
                    decls[prop.strip().lower()] = " ".join(val.split())
            rules.append((selectors, decls))
        i = j
    return rules


def has_declaration(rules: list[tuple[list[str], dict[str, str]]], selector: str, prop: str, value: str) -> bool:
    target = " ".join(selector.split())
    prop = prop.lower()
    expected = " ".join(value.split())
    return any(target in selectors and decls.get(prop) == expected for selectors, decls in rules)


def main() -> None:
    stylesheet = Path("listing.css")
    assert stylesheet.exists(), "shared listing.css is missing"
    css = stylesheet.read_text(encoding="utf-8")
    rules = parse_css_rules(css)

    for token in REQUIRED_TOKENS:
        assert token in css, f"missing design token: {token}"
    for selector in REQUIRED_COMPONENTS:
        assert selector in css, f"missing component selector: {selector}"

    assert "https://fonts.googleapis.com" not in css, "remote font dependency remains"
    for control in ("button", ".text-link"):
        assert has_declaration(rules, control, "min-height", "44px"), f"buyer control {control} target is shorter than 44px"
    assert has_declaration(rules, ".property-identity h1 a", "min-height", "32px"), "property home-link target is shorter than 32px"

    design = Path("DESIGN.md").read_text(encoding="utf-8")
    assert "House-color property narrative" in design, "approved design direction is undocumented"
    assert "#593a32" in design, "shipped dark mahogany approximation is undocumented"
    assert has_declaration(rules, ".masthead", "background", "var(--mahogany)"), "masthead must use house dark mahogany"
    assert "--pewter-green" not in css, "historical door paint must not anchor current buyer palette"
    assert "The Woodland Survey" not in design, "superseded design direction remains"

    for page in PAGES:
        html = Path(page).read_text(encoding="utf-8")
        assert '<meta name="viewport" content="width=device-width, initial-scale=1">' in html, f"{page}: viewport metadata missing"
        assert '<link rel="stylesheet" href="listing.css">' in html, f"{page}: stylesheet missing"
        assert not re.search(r"<style\b", html, re.I), f"{page}: embedded stylesheet remains"
        assert not re.search(r"\sstyle=", html, re.I), f"{page}: inline style remains"

    print(f"PASS: buyer styles wired across {len(PAGES)} pages")


if __name__ == "__main__":
    main()
