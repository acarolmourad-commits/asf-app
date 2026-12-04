import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VALID_GROUPS = {"mar", "performance", "bem-estar", "comunidade", "aprendizado", "viagens"}


class AppGroupsRegistryTests(unittest.TestCase):
    def setUp(self):
        self.registry = json.loads((ROOT / "data/apps.json").read_text(encoding="utf-8"))
        self.network = (ROOT / "asf-network.js").read_text(encoding="utf-8")

    def test_every_app_has_a_valid_related_group(self):
        apps = self.registry["apps"]
        self.assertEqual(len({app["slug"] for app in apps}), len(apps))
        for app in apps:
            with self.subTest(slug=app["slug"]):
                self.assertIn(app.get("related_group"), VALID_GROUPS)

    def test_network_group_map_matches_registry(self):
        match = re.search(r"var APP_GROUPS=(\{.*?\});", self.network, flags=re.S)
        self.assertIsNotNone(match)
        actual = json.loads(match.group(1))
        expected = {app["slug"]: app["related_group"] for app in self.registry["apps"]}
        expected["asf-clube"] = "comunidade"
        self.assertEqual(actual, expected)

    def test_guide_uses_safety_accurate_copy_and_consistent_count(self):
        guide = (ROOT / "guia-apps.html").read_text(encoding="utf-8")
        self.assertIn("49 aplicativos gratuitos e um atalho para a Carteirinha ASF", guide)
        self.assertIn("Contatos de emergência e compartilhamento voluntário de localização", guide)
        self.assertIn("Informação de segurança sobre apneia e apagamento em águas rasas; sem exercícios de retenção de ar", guide)
        self.assertNotIn("Botão de emergência com geolocalização", guide)
        self.assertNotIn("Treinador de apneia para segurança em wipeouts", guide)
        self.assertIn("o ASF SOS não aciona resgate automaticamente", guide)


if __name__ == "__main__":
    unittest.main()
