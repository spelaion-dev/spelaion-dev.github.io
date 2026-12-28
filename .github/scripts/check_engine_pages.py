#!/usr/bin/env python3
"""Check that each engine's page (`/db/clickhouse/`…) says what SpelaionDB's reference says.

The reference is the table of supported engines, which SpelaionDB writes from its own catalog.
By default it is the copy this site publishes, `db/docs/reference/engines/index.html`, so a
release that changes an engine makes this fail until its page is corrected.

An engine page marks what it takes from the reference, and this compares both:

- `<main data-engine="clickhouse">` names its row, and `data-also="valkey"` another engine the
  page speaks for, whose row must say the same (its port apart);
- `<data data-fact="Port" value="8123">8123</data>` is a cell of that row: `value` is the cell as
  the reference has it, and the text is the one `WORDS` gives it here;
- `<li data-no="Agent writes">` is, under "Not there yet", what the reference says "no" to;
  several columns are separated with `|`.

It also checks that each page is in `sitemap.xml` and linked from `/db/`, that its canonical
address is its own, that its title and description are not another page's, that its sample
connection names the engine and its port, and that the files it shows exist.

Run from the root of the site:

    python3 .github/scripts/check_engine_pages.py [--reference PATH]

PATH can be SpelaionDB's own `docs/reference/engines.md`, to check a release before it is out.
It prints what is wrong and ends with 1, or with 0 when all is well. Standard library only.
"""

import argparse
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

SITE = "https://spelaion.dev"
REFERENCE = "db/docs/reference/engines/index.html"
NOT_ENGINES = {"docs"}

YES_NO = {"yes": "Yes", "no": "No"}
# How a page writes each value of the reference. `None`: as it is.
WORDS = {
    "Reached by": {"network": "Network", "file": "A file on your computer"},
    "Port": None,
    "Language": {"Own dialect": "SQL, in its own dialect", "Not SQL": "Its own, not SQL"},
    "Read-only and agents": YES_NO,
    "Agent writes": YES_NO,
    "Agent plans": YES_NO,
}


class Table(HTMLParser):
    """The rows of the tables of a page, as lists of text."""

    def __init__(self):
        super().__init__()
        self.rows, self.cell = [], None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.rows.append([])
        elif tag in ("td", "th"):
            self.cell = ""

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.rows[-1].append(" ".join(self.cell.split()))
            self.cell = None

    def handle_data(self, data):
        if self.cell is not None:
            self.cell += data


def read_reference(text):
    """The engines by id, each one a dict of its row by column."""
    if re.search(r"<t[dh]\b", text):
        table = Table()
        table.feed(text)
        rows = table.rows
    else:
        rows = [
            [cell.strip().replace("`", "") for cell in line.strip().strip("|").split("|")]
            for line in text.splitlines()
            if line.lstrip().startswith("|")
        ]
    engines, columns = {}, None
    for row in rows:
        if "Id" in row and "Port" in row:
            columns = row
        elif columns and len(row) == len(columns) and not set("".join(row)) <= set("-: "):
            engine = dict(zip(columns, row))
            # An engine that opens with another's driver says so after its id: “valkey (connection of Redis)”.
            engine["Id"] = engine["Id"].split()[0]
            engines[engine["Id"]] = engine
    missing = {"Status", *WORDS} - set(columns or [])
    if not engines or missing:
        raise ValueError(f"no table of engines with the columns {', '.join(sorted(missing)) or 'expected'}")
    return engines


class Page(HTMLParser):
    """What the check needs of a page."""

    def __init__(self, text):
        super().__init__()
        self.engine, self.also = None, []
        self.facts, self.no = [], []
        self.title, self.description, self.addresses = "", "", {}
        self.links, self.files, self.samples = [], [], []
        self.open = None
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "main":
            self.engine = a.get("data-engine")
            self.also = (a.get("data-also") or "").split()
        elif tag == "title":
            self.open = "title"
        elif tag == "data" and "data-fact" in a:
            self.facts.append([a["data-fact"], a.get("value", ""), ""])
            self.open = "data"
        elif tag == "pre":
            self.samples.append("")
            self.open = "pre"
        elif tag == "meta" and a.get("name") == "description":
            self.description = a.get("content", "")
        elif tag == "meta" and a.get("property") == "og:url":
            self.addresses["og:url"] = a.get("content")
        elif tag == "link" and a.get("rel") == "canonical":
            self.addresses["canonical"] = a.get("href")
        if "data-no" in a:
            self.no += [column.strip() for column in a["data-no"].split("|")]
        if tag == "a" and a.get("href"):
            self.links.append(a["href"])
        for name in ("src", "srcset", "href"):
            if (a.get(name) or "").startswith("/"):
                self.files.append(a[name])

    def handle_endtag(self, tag):
        if tag == self.open:
            self.open = None

    def handle_data(self, data):
        if self.open == "title":
            self.title += data
        elif self.open == "data":
            self.facts[-1][2] += data
        elif self.open == "pre":
            self.samples[-1] += data


def exists(root, address):
    path = root / re.split(r"[?#]", address)[0].lstrip("/")
    return (path / "index.html").is_file() if address.split("#")[0].endswith("/") else path.is_file()


def check_facts(page, engine):
    """What the page says of its engine that the reference does not."""
    said = {}
    for column, value, text in page.facts:
        said[column] = value
        if column not in WORDS:
            yield f"“{column}” is not a column this check knows"
            continue
        if value != engine[column]:
            yield f"{column}: the page says “{value}” and the reference “{engine[column]}”"
        words = value if WORDS[column] is None else WORDS[column].get(value)
        if words is None:
            yield f"{column}: there are no words for “{value}”: add them to WORDS"
        elif " ".join(text.split()) != words:
            yield f"{column}: “{value}” is written “{words}”, not “{' '.join(text.split())}”"
    for column in WORDS:
        if engine[column] and column not in said:
            yield f"{column}: the page does not say it (the reference: “{engine[column]}”)"
    refused = {column for column in WORDS if engine[column] == "no"}
    for column in sorted(refused - set(page.no)):
        yield f"{column}: the reference says “no”, and it is not under “Not there yet”"
    for column in sorted(set(page.no) - refused):
        yield f"{column}: it is under “Not there yet”, and the reference says “{engine.get(column, 'nothing')}”"


def check_samples(page, engine):
    """A sample connection that names another engine or a port that is not the usual one."""
    named = [name for text in page.samples for name in re.findall(r'^engine = "(.*?)"', text, re.M)]
    if named != [engine["Id"]]:
        yield f"the sample connection should be one of “{engine['Id']}”, not of {named or 'none'}"
    for text in page.samples:
        if re.search(r"^engine = ", text, re.M):
            for port in re.findall(r"^port = (\d+)", text, re.M):
                if port != engine["Port"]:
                    yield f"the sample connection’s port is {port}, and the reference’s {engine['Port']}"


def check(root, reference):
    """Everything that is wrong, as lines of text, and the engines that have a page."""
    engines = read_reference(reference)
    problems, pages = [], {}
    for path in sorted((root / "db").glob("*/index.html")):
        slug = path.parent.name
        if slug not in NOT_ENGINES:
            pages[slug] = Page(path.read_text(encoding="utf-8"))

    sitemap = re.findall(r"<loc>\s*(.*?)\s*</loc>", (root / "sitemap.xml").read_text(encoding="utf-8"))
    product = Page((root / "db/index.html").read_text(encoding="utf-8"))
    titles, descriptions = {}, {}

    for slug, page in pages.items():
        def wrong(text):
            problems.append(f"/db/{slug}/: {text}")

        address = f"{SITE}/db/{slug}/"
        if page.engine != slug:
            wrong(f"its <main> should have data-engine=\"{slug}\", the engine’s id")
        if slug not in engines:
            wrong("the reference has no engine with this id")
        else:
            engine = engines[slug]
            if engine["Status"] != "Available":
                wrong(f"the reference says the engine is “{engine['Status']}”")
            for problem in [*check_facts(page, engine), *check_samples(page, engine)]:
                wrong(problem)
            for other in page.also:
                if other not in engines:
                    wrong(f"the reference has no engine “{other}”, which the page speaks for")
                    continue
                for column in ["Status", *WORDS]:
                    if column != "Port" and engines[other][column] != engine[column]:
                        wrong(f"{column}: it is “{engines[other][column]}” on {other}, not “{engine[column]}”")
        for name in ("canonical", "og:url"):
            if page.addresses.get(name) != address:
                wrong(f"its {name} should be {address}")
        if sitemap.count(address) != 1:
            wrong("it should be in sitemap.xml, once")
        if f"/db/{slug}/" not in product.links:
            wrong("/db/ does not link to it")
        for seen, text, what in ((titles, page.title, "title"), (descriptions, page.description, "description")):
            if not text.strip():
                wrong(f"it has no {what}")
            elif text in seen:
                wrong(f"its {what} is the one of /db/{seen[text]}/")
            seen.setdefault(text, slug)
        for file in sorted(set(page.files)):
            if not exists(root, file):
                wrong(f"{file} does not exist")

    for address in sitemap:
        found = re.fullmatch(re.escape(SITE) + r"/db/([^/]+)/", address)
        if found and found[1] not in pages:
            problems.append(f"sitemap.xml: {address} has no page")
    for link in sorted(set(product.links)):
        found = re.fullmatch(r"/db/([^/#?]+)/", link)
        if found and found[1] not in pages and found[1] not in NOT_ENGINES:
            problems.append(f"/db/: its link to {link} has no page")
    return problems, sorted(pages)


def main():
    parser = argparse.ArgumentParser(description="Check the engine pages against SpelaionDB's reference.")
    parser.add_argument("--reference", help=f"the table of engines, HTML or Markdown (default: {REFERENCE})")
    parser.add_argument("--root", default=".", help="the root of the site (default: this folder)")
    args = parser.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    root = Path(args.root)
    reference = Path(args.reference) if args.reference else root / REFERENCE
    problems, pages = check(root, reference.read_text(encoding="utf-8"))
    for problem in problems:
        print(problem)
    if not pages:
        print("There are no engine pages under db/")
    if problems or not pages:
        return 1
    print(f"{len(pages)} engine pages say what the reference says: {', '.join(pages)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
