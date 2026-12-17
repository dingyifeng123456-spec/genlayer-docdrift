import importlib.util
import pathlib
import sys
import types
import unittest


def _install_genlayer_stub():
    """Install a GenVM-faithful genlayer SDK stub for offline unit tests."""
    mod = types.ModuleType("genlayer")

    class Address:
        def __init__(self, hex_addr: str):
            self.as_hex = hex_addr.lower()

        def __eq__(self, other):
            return isinstance(other, Address) and self.as_hex == other.as_hex

        def __hash__(self):
            return hash(self.as_hex)

        def __str__(self):
            return self.as_hex

    class u256(int):
        def __new__(cls, value=0):
            iv = int(value)
            if iv < 0:
                raise ValueError("u256 cannot be negative")
            return super().__new__(cls, iv)

    class DynArray(list):
        def __new__(cls, *args, **kwargs):
            raise TypeError("this class can't be instantiated by user")

        @classmethod
        def _allocate(cls):
            return list.__new__(cls)

        def __class_getitem__(cls, item):
            return cls

    class TreeMap(dict):
        def __new__(cls, *args, **kwargs):
            raise TypeError("this class can't be instantiated by user")

        @classmethod
        def _allocate(cls):
            return dict.__new__(cls)

        def __class_getitem__(cls, item):
            return cls

    class _BaseContract:
        def __new__(cls, *args, **kwargs):
            inst = super().__new__(cls)
            for name, ann in getattr(cls, "__annotations__", {}).items():
                ann_str = str(ann)
                if "DynArray" in ann_str:
                    setattr(inst, name, DynArray._allocate())
                elif "TreeMap" in ann_str:
                    setattr(inst, name, TreeMap._allocate())
            return inst

    def allow_storage(cls):
        return cls

    class _Message:
        sender_address = Address("0x1111111111111111111111111111111111111111")

    class _WebResponse:
        def __init__(self, status: int, body: bytes):
            self.status = status
            self.body = body

    class _Web:
        def __init__(self):
            self.get_handler = lambda url: _WebResponse(200, b"Documentation and contract source code content")
            self.render_handler = lambda url, mode="text": "Sample rendered page content for cross-check"

        def get(self, url: str):
            return self.get_handler(url)

        def render(self, url: str, mode: str = "text"):
            return self.render_handler(url, mode=mode)

    class _Nondet:
        def __init__(self):
            self.web = _Web()
            self.exec_prompt_handler = (
                lambda prompt: '{"sync_score": 92, "verdict": "IN_SYNC", "mismatches": [], "summary": "All documented functions match source code."}'
            )

        def exec_prompt(self, prompt: str):
            return self.exec_prompt_handler(prompt)

    class _EqPrinciple:
        def strict_eq(self, fn):
            return fn()

        def prompt_comparative(self, fn, principle: str):
            return fn()

    class _Public:
        @staticmethod
        def write(fn):
            return fn

        @staticmethod
        def view(fn):
            return fn

    class _GL:
        Contract = _BaseContract
        message = _Message()
        nondet = _Nondet()
        eq_principle = _EqPrinciple()
        public = _Public()

    mod.Address = Address
    mod.u256 = u256
    mod.DynArray = DynArray
    mod.TreeMap = TreeMap
    mod.allow_storage = allow_storage
    mod.gl = _GL()
    sys.modules["genlayer"] = mod
    return mod


def _load_contract():
    stub = _install_genlayer_stub()
    contract_path = pathlib.Path(__file__).resolve().parents[1] / "contracts" / "doc_drift.py"
    spec = importlib.util.spec_from_file_location("doc_drift", contract_path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module, stub


class TestDocDrift(unittest.TestCase):
    def setUp(self):
        self.mod, self.gl_mod = _load_contract()
        self.owner = self.gl_mod.Address("0x1111111111111111111111111111111111111111")
        self.alice = self.gl_mod.Address("0x2222222222222222222222222222222222222222")
        self.gl_mod.gl.message.sender_address = self.owner
        self.contract = self.mod.DocDrift(0, 0)  # verifies Studio default-0 fallback

    def test_default_thresholds_and_register(self):
        stats = self.contract.get_stats()
        self.assertEqual(stats["in_sync_threshold"], 80)
        self.assertEqual(stats["minor_drift_threshold"], 50)
        self.assertEqual(stats["project_count"], 0)

        self.gl_mod.gl.message.sender_address = self.alice
        self.contract.register_project(
            "sla-oracle",
            "GenLayer SLA Oracle",
            "https://raw.githubusercontent.com/example/sla/main/README.md",
            "https://raw.githubusercontent.com/example/sla/main/contracts/sla_oracle.py",
        )
        proj = self.contract.get_project("sla-oracle")
        self.assertEqual(proj["verdict"], "PENDING")
        self.assertEqual(proj["sync_score"], 0)
        self.assertEqual(self.contract.get_stats()["pending_count"], 1)

    def test_two_stage_audit_and_reaudit_verdict_transitions(self):
        self.contract.register_project(
            "escrow-v3",
            "Escrow Demo",
            "https://example.org/README.md",
            "https://example.org/contract.py",
        )

        # Stage 1: IN_SYNC (92 >= 80) + deterministic signal extraction count
        self.gl_mod.gl.nondet.web.get_handler = lambda url: types.SimpleNamespace(
            status=200,
            body=(
                b"def probe_service(id): pass\ndef get_uptime(id): pass\n# 0xBf4F75fD3D21240120b94cC965295D298b9A96dB"
                if "contract" in url
                else b"Documentation for probe_service and get_uptime on 0xBf4F75fD3D21240120b94cC965295D298b9A96dB"
            ),
        )
        verdict = self.contract.audit_sync("escrow-v3")
        self.assertEqual(verdict, "IN_SYNC")
        proj = self.contract.get_project("escrow-v3")
        self.assertEqual(proj["sync_score"], 92)
        self.assertEqual(proj["audit_count"], 1)
        self.assertEqual(proj["symbols_count"], 2)
        self.assertEqual(proj["addresses_count"], 1)

        # Re-audit with MINOR_DRIFT + markdown code fences (score 65 in 50..79)
        self.gl_mod.gl.nondet.exec_prompt_handler = (
            lambda prompt: '```json\n{"sync_score": 65, "verdict": "IN_SYNC", "mismatches": ["README lists old method foo()"], "summary": "README references deprecated foo() method."}\n```'
        )
        verdict2 = self.contract.audit_sync("escrow-v3")
        # Contract enforces threshold deterministically even if LLM labeled verdict differently
        self.assertEqual(verdict2, "MINOR_DRIFT")

        # Re-audit with MAJOR_DRIFT (score 25 < 50)
        self.gl_mod.gl.nondet.exec_prompt_handler = (
            lambda prompt: '{"sync_score": 25, "verdict": "MAJOR_DRIFT", "mismatches": ["Contract address mismatch", "Missing judge()"], "summary": "Docs describe obsolete v3 API."}'
        )
        verdict3 = self.contract.audit_sync("escrow-v3")
        self.assertEqual(verdict3, "MAJOR_DRIFT")

        history = self.contract.get_audit_history("escrow-v3")
        self.assertEqual(len(history), 3)
        self.assertEqual([h["verdict"] for h in history], ["IN_SYNC", "MINOR_DRIFT", "MAJOR_DRIFT"])
        self.assertEqual(self.contract.list_projects("MAJOR_DRIFT")[0]["slug"], "escrow-v3")

    def test_reachability_failure_and_guards(self):
        self.contract.register_project(
            "dead-docs",
            "Broken Docs",
            "https://example.org/404.md",
            "https://example.org/code.py",
        )
        self.gl_mod.gl.nondet.web.get_handler = lambda url: types.SimpleNamespace(
            status=404 if "404" in url else 200,
            body=b"Not Found" if "404" in url else b"class Foo(gl.Contract): pass # valid source",
        )
        with self.assertRaises(ValueError) as ctx:
            self.contract.audit_sync("dead-docs")
        self.assertIn("DOCS_HTTP_ERROR:404", str(ctx.exception))

        # Duplicate pair blocked
        with self.assertRaises(ValueError):
            self.contract.register_project(
                "dead-docs-2",
                "Duplicate",
                "https://example.org/404.md",
                "https://example.org/code.py",
            )

        # Identical docs & code URLs blocked
        with self.assertRaises(ValueError):
            self.contract.register_project(
                "same-url",
                "Same",
                "https://example.org/a",
                "https://example.org/a",
            )

    def test_permissions_pause_and_ring_buffer_bound(self):
        self.gl_mod.gl.message.sender_address = self.alice
        self.contract.register_project(
            "ring-test",
            "Ring Test",
            "https://example.org/docs",
            "https://example.org/code",
        )

        # Non-owner cannot change thresholds or update Alice's project
        with self.assertRaises(PermissionError):
            self.contract.set_thresholds(85, 55)

        self.gl_mod.gl.message.sender_address = self.gl_mod.Address("0x3333333333333333333333333333333333333333")
        with self.assertRaises(PermissionError):
            self.contract.update_project_urls("ring-test", "https://example.org/d2", "https://example.org/c2", True)

        # Fill > MAX_AUDIT_HISTORY audits to verify ring-buffer stays bounded at 50
        for _ in range(55):
            self.contract.audit_sync("ring-test")
        history = self.contract.get_audit_history("ring-test")
        self.assertEqual(len(history), self.mod.MAX_AUDIT_HISTORY)
        self.assertEqual(self.contract.get_stats()["total_audits"], 55)

        # Pause blocks further audits
        self.gl_mod.gl.message.sender_address = self.alice
        self.contract.update_project_urls("ring-test", "https://example.org/d2", "https://example.org/c2", False)
        with self.assertRaises(ValueError):
            self.contract.audit_sync("ring-test")

    def test_url_change_resets_verdict_and_clears_findings_while_retaining_history(self):
        self.gl_mod.gl.message.sender_address = self.alice
        self.contract.register_project(
            "drift-reset",
            "Drift Reset",
            "https://example.org/v1/README.md",
            "https://example.org/v1/contract.py",
        )
        self.gl_mod.gl.nondet.web.get_handler = lambda url: types.SimpleNamespace(
            status=200,
            body=(
                b"def verify(x): pass\n# 0xBf4F75fD3D21240120b94cC965295D298b9A96dB"
                if "contract" in url
                else b"Documentation covering verify(x) for 0xBf4F75fD3D21240120b94cC965295D298b9A96dB"
            ),
        )
        self.gl_mod.gl.nondet.exec_prompt_handler = (
            lambda prompt: '{"sync_score": 68, "verdict": "MINOR_DRIFT", "mismatches": ["Missing param docs"], "summary": "Minor drift on v1."}'
        )
        self.assertEqual(self.contract.audit_sync("drift-reset"), "MINOR_DRIFT")

        # Toggling active without changing URLs preserves current audit results
        self.contract.update_project_urls(
            "drift-reset",
            "https://example.org/v1/README.md",
            "https://example.org/v1/contract.py",
            False,
        )
        unchanged = self.contract.get_project("drift-reset")
        self.assertEqual(unchanged["verdict"], "MINOR_DRIFT")
        self.assertEqual(unchanged["sync_score"], 68)
        self.assertEqual(unchanged["mismatches"], ["Missing param docs"])

        # Changing either URL resets current verdict/score/findings to PENDING while retaining history
        self.gl_mod.gl.message.sender_address = self.owner
        self.contract.update_project_urls(
            "drift-reset",
            "https://example.org/v2/README.md",
            "https://example.org/v1/contract.py",
            True,
        )
        reset_proj = self.contract.get_project("drift-reset")
        self.assertEqual(reset_proj["verdict"], "PENDING")
        self.assertEqual(reset_proj["sync_score"], 0)
        self.assertEqual(reset_proj["symbols_count"], 0)
        self.assertEqual(reset_proj["addresses_count"], 0)
        self.assertEqual(reset_proj["mismatches"], [])
        self.assertEqual(reset_proj["audit_count"], 1)
        self.assertEqual(self.contract.list_projects("MINOR_DRIFT"), [])
        self.assertEqual(self.contract.list_projects("PENDING")[0]["slug"], "drift-reset")
        self.assertEqual(self.contract.get_stats()["pending_count"], 1)

        history = self.contract.get_audit_history("drift-reset")
        self.assertEqual(len(history), 1)
        self.assertEqual(history[0]["verdict"], "MINOR_DRIFT")
        self.assertEqual(history[0]["sync_score"], 68)


if __name__ == "__main__":
    unittest.main()