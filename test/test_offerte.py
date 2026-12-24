import json
import unittest
from tools.offerte import estrai, JW


class Offerte(unittest.TestCase):
    def test_solo_noleggio_italiano_dello_stesso_film(self):
        def azione(prezzo, tipo='LeaseOut', area='IT', valuta='EUR'):
            return {'expectsAcceptanceOf': {
                'eligibleRegion': {'name': area}, 'availability': 'https://schema.org/InStock',
                'offeredBy': {'name': 'Video'}, 'businessFunction': '#' + tipo,
                'priceCurrency': valuta, 'price': prezzo}}

        film = {'@type': 'Movie', '@id': JW + 'film', 'potentialAction': [
            azione(3.99), azione(.99), azione(.49, 'Sell'), azione(.29, area='FR'),
            azione(.19, valuta='USD')]}
        pagina = '<script type="application/ld+json">' + json.dumps({'@graph': [film]}) + '</script>"ExternalIds","tt123"'
        self.assertIsNone(estrai(pagina, {'imdbId': 'tt456'}))
        self.assertEqual(estrai(pagina, {'imdbId': 'tt123'})['noleggi'], {'Video': 99})

    def test_apple_originals(self):
        from tools.offerte import filtra_apple
        def piani(film):
            return filtra_apple(film, dict(inclusi=['Apple TV', 'Netflix'], noleggi={'Apple TV Store': 399}))
        self.assertEqual(piani({'title': 'The Accountant'}), dict(inclusi=['Netflix'], noleggi={}))
        self.assertIn('Apple TV+', piani({'title': 'Tenzing'})['inclusi'])
        self.assertIn('Apple TV+', piani({'tmdbId': 911430, 'title': 'F1: Il film'})['inclusi'])
