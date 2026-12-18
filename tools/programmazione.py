"""Aggiorna i cartelloni giornalieri MYmovies delle sale preferite (zona De Angeli e dintorni)."""
import json
import re
from datetime import datetime, date, timedelta
from html import unescape
from pathlib import Path
from urllib.request import urlopen
from zoneinfo import ZoneInfo

# Ordinate per distanza da piazzale De Angeli.
SALE = {
    "notorious-gloria": "milano/5547",
    "citylife-anteo": "milano/23208",
    "ducale": "milano/5441",
    "ariosto": "milano/5430",
    "mexico": "milano/5546",
    "anteo-palazzo": "milano/5431",
    "notorious-merlata": "milano/24450",
    "the-space-rozzano": "milano/rozzano/20142",
    "uci-bicocca": "milano/6748",
    "notorious-sesto": "milano/sestosangiovanni/6079",
}


def cartellone(percorso, giorno):
    url = f"https://www.mymovies.it/cinema/{percorso}/"
    with urlopen(url, timeout=30) as risposta:
        pagina = risposta.read().decode(risposta.headers.get_content_charset() or "utf-8")
    titoli = set()
    for scheda in pagina.split('class="schedine-titolo"')[1:]:
        titolo = re.match(r'>\s*<a\b[^>]*\btitle="([^"]+)"', scheda)
        oggi = scheda.partition("OGGI AL CINEMA")[2]
        orari = oggi.partition('orari-dettaglio')[2].partition('</div></div>')[0]
        if titolo and url in oggi.partition('orari-dettaglio')[0] and re.search(r'>\d{1,2}:\d{2}</span>', orari):
            titoli.add(unescape(titolo[1]).strip())
    if not titoli:
        raise ValueError(f"Nessun orario verificabile per {url}")
    return [{"titolo": titolo, "finoAl": giorno} for titolo in sorted(titoli)]


def registra(dati, sale, giorno):
    storico = dict(dati.get("storico", {}))
    per_sala = dict(dati.get("storicoSale", {}))
    for elenco in (dati.get("sale", {}), sale):
        per_giorno = {}
        for nome, film in elenco.items():
            if film:
                per_sala.setdefault(film[0]["finoAl"], {})[nome] = [v["titolo"] for v in film]
            for voce in film:
                conteggi = per_giorno.setdefault(voce["finoAl"], {})
                titolo = voce["titolo"]
                conteggi[titolo] = conteggi.get(titolo, 0) + 1
        storico.update(per_giorno)
    limite = (date.fromisoformat(giorno) - timedelta(days=14)).isoformat()
    return {"sale": sale, "storicoSale": {d: per_sala[d] for d in sorted(per_sala) if limite <= d <= giorno},
            "storico": {d: storico[d] for d in sorted(storico) if limite <= d <= giorno}}


if __name__ == "__main__":
    giorno = datetime.now(ZoneInfo("Europe/Rome")).date().isoformat()
    destinazione = Path(__file__).resolve().parents[1] / "data/programmazione.json"
    precedenti = json.loads(destinazione.read_text()).get("sale", {})
    sale, errori = {}, []
    for nome, percorso in SALE.items():
        try:
            sale[nome] = cartellone(percorso, giorno)
            print(f"{nome}: {len(sale[nome])} titoli per {giorno}")
        except Exception as errore:
            # Con dieci sale una chiusura o una pagina vuota è normale: la sala
            # tiene l'ultimo cartellone valido, che la PWA mostra come "in attesa".
            errori.append(nome)
            sale[nome] = precedenti.get(nome, [])
            print(f"{nome}: lettura non riuscita ({errore}), conservo il cartellone precedente")
    if len(errori) == len(SALE):
        raise SystemExit("Nessuna sala leggibile: pubblicazione annullata")
    temporaneo = destinazione.with_suffix(".tmp")
    temporaneo.write_text(json.dumps(registra(json.loads(destinazione.read_text()), sale, giorno), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporaneo.replace(destinazione)
