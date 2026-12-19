import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../js/cloud.js', import.meta.url), 'utf8');

/* Simula la pagina senza sessione: Supabase risponde al codice con l'errore scelto. */
function avvia(risposta) {
  const elements = {};
  const el = key => elements[key] ||= {hidden:true, value:'', disabled:false,
    querySelector:el, querySelectorAll:()=>[], addEventListener(){}, setAttribute(){}, select(){ this.selezionato = true; }, contains:()=>false};
  const state = {};
  runInNewContext(script, {
    URL, URLSearchParams, setTimeout, SUPABASE_URL:'test', SUPABASE_ANON_KEY:'test', ACCESSO_EMAIL:'accesso@cineteca.invalid',
    location:{href:'https://example.org/cineteca/', search:''},
    navigator:{onLine:true},
    document:{getElementById:el, querySelectorAll:()=>[], addEventListener(){}},
    window:{addEventListener(){}, supabase:{createClient(){
      return {
        auth:{
          onAuthStateChange(f){ state.cambio = f; },
          async signInWithPassword(dati){ state.login = dati; return {error:risposta}; }
        },
        functions:{invoke(){}}
      };
    }}},
    Profilo:{chiudi(){}}, Store:{subscribe(){}, localeOk:()=>true, profilo:()=>null}
  });
  return {state, el};
}

test('Senza sessione chiede solo il codice, mai l’email', () => {
  const {state,el} = avvia(null);
  state.cambio('INITIAL_SESSION', null);
  assert.equal(el('accesso-form').hidden, false);
  assert.match(el('accesso-info').textContent, /codice/);
});

test('Il codice entra con l’account unico di Cineteca', async () => {
  const {state,el} = avvia(null);
  el('codice-accesso').value = 'il-mio-codice';
  await el('accesso-form').onsubmit({preventDefault(){}});
  assert.deepEqual({...state.login}, {email:'accesso@cineteca.invalid', password:'il-mio-codice'});
});

test('Un codice sbagliato lo dice senza dettagli', async () => {
  const {el} = avvia({status:400, message:'Invalid login credentials'});
  el('codice-accesso').value = 'sbagliato';
  await el('accesso-form').onsubmit({preventDefault(){}});
  assert.equal(el('accesso-info').textContent, 'Codice non corretto.');
  assert.equal(el('codice-accesso').selezionato, true);
});
