// tmdb — ricerca e scheda di un film su TMDB per la Cineteca.
// La chiave TMDB resta un segreto della funzione (TMDB_KEY) e non arriva
// mai al browser. Rispondono solo gli utenti con accesso alla Cineteca.
//   GET ?cerca=testo   → fino a 12 risultati
//   GET ?film=12345    → scheda completa nel formato della libreria
//   GET ?trailer=12345 → link YouTube del trailer, italiano se c'è

const API = 'https://api.themoviedb.org/3';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};
const PAESI: Record<string, string> = {
  'United States of America': 'USA', 'United Kingdom': 'Gran Bretagna', 'France': 'Francia',
  'Spain': 'Spagna', 'Germany': 'Germania', 'Italy': 'Italia', 'Japan': 'Giappone',
  'South Korea': 'Corea del Sud', 'China': 'Cina', 'Canada': 'Canada', 'Australia': 'Australia',
  'New Zealand': 'Nuova Zelanda', 'Ireland': 'Irlanda', 'Belgium': 'Belgio', 'Netherlands': 'Paesi Bassi',
  'Sweden': 'Svezia', 'Denmark': 'Danimarca', 'Norway': 'Norvegia', 'Mexico': 'Messico',
  'Brazil': 'Brasile', 'India': 'India', 'Argentina': 'Argentina', 'Poland': 'Polonia',
  'Switzerland': 'Svizzera', 'Finland': 'Finlandia', 'Austria': 'Austria', 'Hong Kong': 'Hong Kong',
  'Czech Republic': 'Repubblica Ceca', 'Czechia': 'Repubblica Ceca', 'Russia': 'Russia',
  'Israel': 'Israele', 'Iran': 'Iran', 'South Africa': 'Sudafrica', 'Taiwan': 'Taiwan',
};

const json = (dati: unknown, status = 200) =>
  new Response(JSON.stringify(dati), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function tmdb(path: string, params: Record<string, string> = {}) {
  const url = new URL(API + path);
  url.searchParams.set('api_key', Deno.env.get('TMDB_KEY') ?? '');
  url.searchParams.set('language', 'it-IT');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  return res.json();
}

async function haAccesso(auth: string | null) {
  if (!auth) return false;
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/cineteca_accesso`, {
    method: 'POST',
    headers: { apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '', Authorization: auth, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!res.ok) return false;
  return (await res.json()) !== null;
}

function uscitaIt(d: any) {
  const it = (d.release_dates?.results || []).find((r: any) => r.iso_3166_1 === 'IT');
  for (const tipo of [3, 2, 4, 6]) {
    const t = it?.release_dates.find((x: any) => x.type === tipo);
    if (t) return t.release_date.slice(0, 10);
  }
  return d.release_date || null;
}

// Il trailer migliore: prima italiano, poi inglese; un Trailer batte un Teaser.
function sceltaTrailer(video: any[]) {
  const punti = (v: any) => (v.iso_639_1 === 'it' ? 0 : v.iso_639_1 === 'en' ? 10 : 20)
    + (v.type === 'Trailer' ? 0 : 5) + (v.official ? 0 : 1);
  return video.filter((v: any) => v.site === 'YouTube' && /trailer|teaser/i.test(v.type)).sort((a: any, b: any) => punti(a) - punti(b))[0];
}

function scheda(d: any) {
  const registi = (d.credits?.crew || []).filter((c: any) => c.job === 'Director').map((c: any) => c.name);
  const castDetail = (d.credits?.cast || []).slice(0, 12)
    .map((c: any) => ({ name: c.name, character: c.character || null, profile: c.profile_path || null }));
  const video = sceltaTrailer(d.videos?.results || []);
  return {
    tmdbId: d.id, imdbId: d.imdb_id || null,
    title: d.title, originalTitle: d.original_title,
    release: uscitaIt(d), releaseGlobale: d.release_date || null,
    runtime: d.runtime || null, director: registi[0] || null,
    genres: (d.genres || []).map((g: any) => g.name),
    countries: (d.production_countries || []).map((c: any) => PAESI[c.name] || c.name),
    cast: castDetail.map((c: any) => c.name), castDetail,
    plot: d.overview || null, poster: d.poster_path || null, backdrop: d.backdrop_path || null,
    tmdbRating: d.vote_average || null, tmdbVotes: d.vote_count || null, popularity: d.popularity || null,
    trailer: video ? `https://www.youtube.com/watch?v=${video.key}` : null,
    tagline: d.tagline || null,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    if (!(await haAccesso(req.headers.get('Authorization')))) return json({ errore: 'accesso negato' }, 403);
    if (!Deno.env.get('TMDB_KEY')) return json({ errore: 'TMDB_KEY non configurata' }, 503);
    const url = new URL(req.url);
    const cerca = (url.searchParams.get('cerca') || '').trim().slice(0, 100);
    const film = Number(url.searchParams.get('film'));
    if (cerca.length >= 2) {
      const { results = [] } = await tmdb('/search/movie', { query: cerca, include_adult: 'false', region: 'IT' });
      return json({ risultati: results.slice(0, 12).map((r: any) => ({
        tmdbId: r.id, title: r.title, originalTitle: r.original_title, release: r.release_date || null,
        poster: r.poster_path || null, plot: r.overview || null, popularity: r.popularity || 0,
      })) });
    }
    if (Number.isSafeInteger(film) && film > 0) {
      return json({ film: scheda(await tmdb(`/movie/${film}`, { append_to_response: 'credits,videos,release_dates', include_video_language: 'it,en,null' })) });
    }
    const trailer = Number(url.searchParams.get('trailer'));
    if (Number.isSafeInteger(trailer) && trailer > 0) {
      const { results = [] } = await tmdb(`/movie/${trailer}/videos`, { include_video_language: 'it,en,null' });
      const v = sceltaTrailer(results);
      return json({ trailer: v ? `https://www.youtube.com/watch?v=${v.key}` : null });
    }
    return json({ errore: 'parametri mancanti' }, 400);
  } catch (err) {
    return json({ errore: String((err as Error).message || err) }, 502);
  }
});
