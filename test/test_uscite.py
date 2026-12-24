import unittest
from tools.uscite import titoli_cartellone, integra_annunci


class Cartellone(unittest.TestCase):
    def test_scopri_prima_e_dopo_la_verifica(self):
        oggi = "2026-12-13"
        sale = {"uci-bicocca": [{"titolo": "Exit 8", "finoAl": "2026-12-12"}]}
        self.assertEqual(titoli_cartellone(sale, oggi), {"Exit 8"})
        sale["uci-bicocca"] = [{"titolo": "Altro", "finoAl": oggi}]
        self.assertEqual(titoli_cartellone(sale, oggi), {"Altro"})
        self.assertFalse(titoli_cartellone({}, oggi))

    def test_annuncio_senza_data_tmdb_e_rinvio(self):
        annuncio = dict(tmdbId=1458099, title="Pickpocket", release="2027-01-21", fonteIt="fonte")
        def integra(*film):
            return integra_annunci(film, [annuncio], "2026-12-24", "2027-02-22")
        self.assertTrue(integra()[0]["suggeribile"])
        scheda = dict(tmdbId=1458099, title="Altro titolo", release=None, runtime=88)
        risultato, = integra(scheda)
        self.assertEqual((risultato["title"], risultato["release"], risultato["runtime"]),
                         ("Pickpocket", "2027-01-21", 88))
        scheda["release"] = "2027-03-01"
        self.assertEqual(integra(scheda), [scheda])
        self.assertFalse(integra_annunci([], [annuncio], "2027-01-22", "2027-03-23"))
