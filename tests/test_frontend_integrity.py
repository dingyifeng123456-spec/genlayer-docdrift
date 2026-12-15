import pathlib
import re
import unittest


ROOT = pathlib.Path(__file__).resolve().parents[1]


class TestFrontendIntegrity(unittest.TestCase):
    def setUp(self):
        self.html = (ROOT / "index.html").read_text(encoding="utf-8")
        self.app_js = (ROOT / "assets" / "app.js").read_text(encoding="utf-8")
        self.logic_js = (ROOT / "assets" / "logic.js").read_text(encoding="utf-8")

    def test_all_dom_ids_exist_in_html(self):
        ids_in_html = set(re.findall(r'id="([^"]+)"', self.html))
        # Static IDs looked up via $("...") in app.js
        looked_up = set(re.findall(r'\$\("([^"]+)"\)', self.app_js))
        # Dynamic IDs rendered by JS innerHTML
        dynamic_ids = {"backBoardBtn", "exportReportJsonBtn", "copyBadgeBtn"}
        missing = [i for i in sorted(looked_up - dynamic_ids) if i not in ids_in_html]
        self.assertEqual(missing, [], f"Missing HTML IDs referenced in app.js: {missing}")

    def test_i18n_keys_complete_for_en_and_zh(self):
        data_keys = set(re.findall(r'data-i18n="([^"]+)"', self.html))
        t_keys = set(re.findall(r'\bt\("([^"]+)"', self.app_js))
        all_needed = data_keys | t_keys

        # Extract en and zh blocks from app.js
        en_match = re.search(r"en:\s*\{([\s\S]*?)\n\s*\},\n\s*zh:", self.app_js)
        zh_match = re.search(r"zh:\s*\{([\s\S]*?)\n\s*\},\n\};", self.app_js)
        self.assertIsNotNone(en_match)
        self.assertIsNotNone(zh_match)
        en_keys = set(re.findall(r"^\s*([a-zA-Z0-9_]+):", en_match.group(1), re.M))
        zh_keys = set(re.findall(r"^\s*([a-zA-Z0-9_]+):", zh_match.group(1), re.M))

        self.assertEqual(sorted(all_needed - en_keys), [], "Missing EN translation keys")
        self.assertEqual(sorted(all_needed - zh_keys), [], "Missing ZH translation keys")
        self.assertEqual(sorted(en_keys - zh_keys), [], "EN keys missing in ZH")
        self.assertEqual(sorted(zh_keys - en_keys), [], "ZH keys missing in EN")


if __name__ == "__main__":
    unittest.main()
