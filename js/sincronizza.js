/* Scrittura condizionale per singolo utente, con rilettura in caso di concorrenza. */
async function sincronizza(sb, id, attivo, unisci) {
  const tabella = 'cineteca_profili';
  const uguali = (a, b) => a === b || Boolean(a && b && typeof a === 'object' &&
    typeof b === 'object' && Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(k => Object.hasOwn(b,k) && uguali(a[k], b[k])));
  for (let tentativo = 0; tentativo < 3 && attivo(); tentativo++) {
    const { data:riga, error } = await sb.from(tabella)
      .select('data,updated_at').eq('user_id', id).maybeSingle();
    if (!attivo()) return;
    if (error) throw error;
    const remoto = riga?.data || {};
    unisci({ ...remoto, movies: remoto.movies || {} });
    const locale = Store.stato();
    const campi = ['movies','rinvii','swipe','extra','scartati','riammessi','titoliEsclusi','profilo'];
    if (campi.every(k => uguali(locale[k] || {}, remoto[k] || {}))) return;
    const data = { ...remoto, ...locale };
    const richiesta = riga
      ? sb.from(tabella).update({ data }).eq('user_id', id).eq('updated_at', riga.updated_at)
      : sb.from(tabella).insert({user_id:id, data});
    const esito = await richiesta.select('updated_at').maybeSingle();
    if (!attivo()) return;
    if (esito.error?.code === '23505') continue;
    if (esito.error) throw esito.error;
    if (esito.data) return;
  }
  if (attivo()) throw new Error('Aggiornamento concorrente');
}
