import unittest
from tools.uscite import titoli_cartellone


class Cartellone(unittest.TestCase):
    def test_scopri_prima_e_dopo_la_verifica(self):
        oggi = "2026-12-13"
        sale = {"uci-bicocca": [{"titolo": "Exit 8", "finoAl": "2026-12-12"}]}
        self.assertEqual(titoli_cartellone(sale, oggi), {"Exit 8"})
        sale["uci-bicocca"] = [{"titolo": "Altro", "finoAl": oggi}]
        self.assertEqual(titoli_cartellone(sale, oggi), {"Altro"})
        self.assertFalse(titoli_cartellone({}, oggi))
