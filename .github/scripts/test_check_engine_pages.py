"""Tests of check_engine_pages.py: python3 -m unittest discover .github/scripts"""

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from check_engine_pages import check, read_reference  # noqa: E402

COLUMNS = "| Engine | Id | Status | Reached by | Port | Language | Read-only and agents | Agent writes | Agent plans |"
RULE = "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"
REDIS = "| Redis | `redis` | Available | network | 6379 | Not SQL | no | no | no |"
VALKEY = "| Valkey | `valkey` (connection of Redis) | Available | network | 6379 | Not SQL | no | no | no |"
REFERENCE = "\n".join(["<!-- Generated. -->", "", "# Engines", "", COLUMNS, RULE, REDIS, VALKEY])

PAGE = """<!doctype html><html><head><title>Redis client</title>
<meta name="description" content="A client for Redis.">
<link rel="canonical" href="https://spelaion.dev/db/redis/">
<meta property="og:url" content="https://spelaion.dev/db/redis/"></head>
<body><main data-engine="redis" data-also="valkey"><a href="/db/">SpelaionDB</a>
<data data-fact="Reached by" value="network">Network</data>
<data data-fact="Port" value="6379">6379</data>
<data data-fact="Language" value="Not SQL">Its own, not SQL</data>
<data data-fact="Read-only and agents" value="no">No</data>
<data data-fact="Agent writes" value="no">No</data>
<data data-fact="Agent plans" value="no">No</data>
<pre>engine = "redis"
port = 6379</pre>
<ul><li data-no="Read-only and agents|Agent writes|Agent plans">Agents.</li></ul></main></body></html>"""

SITEMAP = "<urlset><url><loc>https://spelaion.dev/db/</loc></url><url><loc>https://spelaion.dev/db/redis/</loc></url></urlset>"
PRODUCT = '<main><a href="/db/redis/">Redis</a> <a href="/db/docs/">Docs</a></main>'


class CheckEnginePages(unittest.TestCase):
    def problems(self, page=PAGE, reference=REFERENCE, sitemap=SITEMAP, product=PRODUCT):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "db/redis").mkdir(parents=True)
            (root / "db/redis/index.html").write_text(page, encoding="utf-8")
            (root / "db/index.html").write_text(product, encoding="utf-8")
            (root / "sitemap.xml").write_text(sitemap, encoding="utf-8")
            return check(root, reference)[0]

    def assertOneProblem(self, problems, text):
        self.assertEqual(len(problems), 1, problems)
        self.assertIn(text, problems[0])

    def test_a_page_that_agrees_has_no_problems(self):
        self.assertEqual(self.problems(), [])

    def test_the_reference_is_read_from_markdown_and_from_the_published_page(self):
        cells = lambda line, tag: "".join(f"<{tag}>{c.strip().replace('`', '')}</{tag}>" for c in line.strip("| ").split("|"))
        html = f"<!doctype html><table><tr>{cells(COLUMNS, 'th')}</tr><tr>{cells(REDIS, 'td')}</tr></table>"
        self.assertEqual(read_reference(html)["redis"], read_reference(REFERENCE)["redis"])

    def test_a_reference_without_its_table_is_an_error(self):
        with self.assertRaises(ValueError):
            read_reference("# Engines")
        with self.assertRaises(ValueError):
            read_reference(REFERENCE.replace("Agent plans", "Plans"))

    def test_the_reference_changes(self):
        now_reads = "\n".join([COLUMNS, RULE] + [r.replace("Not SQL | no", "Not SQL | yes") for r in (REDIS, VALKEY)])
        problems = self.problems(reference=now_reads)
        self.assertEqual(len(problems), 2, problems)
        self.assertIn("the page says “no” and the reference “yes”", problems[0])
        self.assertIn("under “Not there yet”, and the reference says “yes”", problems[1])

    def test_the_visible_words_say_something_else(self):
        self.assertOneProblem(self.problems(PAGE.replace('value="no">No</data>\n<pre>', 'value="no">Yes</data>\n<pre>')), "is written “No”, not “Yes”")

    def test_a_fact_is_missing(self):
        self.assertOneProblem(self.problems(PAGE.replace('<data data-fact="Port" value="6379">6379</data>', "")), "the page does not say it")

    def test_a_no_is_not_under_not_there_yet(self):
        self.assertOneProblem(self.problems(PAGE.replace("|Agent plans", "")), "it is not under “Not there yet”")

    def test_the_engine_is_not_available_or_not_there(self):
        planned = REFERENCE.replace("Available", "Planned")
        self.assertOneProblem(self.problems(reference=planned), "“Planned”")
        self.assertOneProblem(self.problems(reference="\n".join([COLUMNS, RULE, VALKEY])), "no engine with this id")

    def test_the_other_engine_of_the_page_differs(self):
        other = REFERENCE.replace(VALKEY, VALKEY.replace("Not SQL | no", "Not SQL | yes"))
        self.assertOneProblem(self.problems(reference=other), "on valkey")

    def test_the_sample_is_of_another_engine_or_port(self):
        self.assertOneProblem(self.problems(PAGE.replace('engine = "redis"', 'engine = "oracle"')), "sample connection should be")
        self.assertOneProblem(self.problems(PAGE.replace("port = 6379", "port = 6380")), "port is 6380")

    def test_a_page_out_of_the_sitemap_or_not_linked(self):
        self.assertOneProblem(self.problems(sitemap="<urlset></urlset>"), "sitemap.xml")
        self.assertOneProblem(self.problems(product="<main></main>"), "does not link to it")

    def test_an_address_without_a_page(self):
        gone = SITEMAP.replace("</urlset>", "<url><loc>https://spelaion.dev/db/trino/</loc></url></urlset>")
        self.assertOneProblem(self.problems(sitemap=gone), "has no page")
        self.assertOneProblem(self.problems(product=PRODUCT.replace("</main>", '<a href="/db/trino/">Trino</a></main>')), "has no page")

    def test_a_wrong_canonical_and_a_missing_picture(self):
        self.assertOneProblem(self.problems(PAGE.replace('rel="canonical" href="https://spelaion.dev/db/redis/"', 'rel="canonical" href="https://spelaion.dev/db/"')), "canonical")
        self.assertOneProblem(self.problems(PAGE.replace("<ul>", '<img src="/db/redis/x.webp"><ul>')), "/db/redis/x.webp does not exist")


if __name__ == "__main__":
    unittest.main()
