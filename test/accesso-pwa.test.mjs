import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../js/cloud.js', import.meta.url), 'utf8');

/* Simula la pagina senza sessione: Supabase risponde al codice con l'errore scelto. */
function avvia(risposta, link='') {
  const elements = {};
  const el = key => elements[key] ||= {hidden:true, value:'', disabled:false,
    querySelector:el, querySelectorAll:()=>[], addEventListener(){}, setAttribute(){}, reset(){}, select(){ this.selezionato = true; }, contains:()=>false};
  const state = {};
  runInNewContext(script, {
    URL, URLSearchParams, setTimeout, SUPABASE_URL:'test', SUPABASE_ANON_KEY:'test', ACCESSO_EMAIL:'accesso@cineteca.invalid',
    history:{replaceState(a,b,url){state.url=url}}, location:{href:'https://example.org/cineteca/'+link, search:''},
    navigator:{onLine:true},
    document:{getElementById:el, querySelectorAll:()=>[], addEventListener(){}},
    window:{addEventListener(){}, supabase:{createClient(){
      return {
        auth:{
          async verifyOtp(params){state.verifica=params;return {error:risposta,data:{session:{},user:{email:'accesso@cineteca.invalid'}}}},
          async updateUser(){ state.modificato=true;return {} },
          async signOut(){state.uscito=true},
          onAuthStateChange(f){ state.cambio = f; },
          async signInWithPassword(dati){ state.login = dati; return {error:risposta}; }
        },
        functions:{invoke(nome){state.funzione=nome;return {data:{ok:true},error:risposta}}}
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

test('Recupero senza destinatario arbitrario e nessun falso invio',async()=>{
  for (const errore of [null,{context:{status:503}},{context:{status:429}}]) {
    const {state,el}=avvia(errore);
    await el('recupera').onclick();
    assert.equal(state.funzione,'recupero');
    assert.match(el('accesso-info').textContent, !errore ? /Controlla la tua email/ :
      errore.context.status===429 ? /10 minuti/ : /non disponibile/);
  }
});
test('Link monouso isolato, verifica prima di aggiornare il codice',async()=>{
  for (const errore of [null,{status:403}]) {
    const {state,el}=avvia(errore,'?recupero=1#recupero=prova');
    assert.equal(state.url,'https://example.org/cineteca/');
    assert.equal(state.cambio,undefined);
    const invia=()=>el('nuovo-accesso').onsubmit({preventDefault(){}});
    el('nuovo-codice').value='solo-per-test';
    await invia();
    assert.equal(state.verifica,undefined);
    el('conferma-codice').value='solo-per-test';
    await invia();
    assert.deepEqual({...state.verifica},{type:'recovery',token_hash:'prova'});
    assert.equal(Boolean(state.modificato),!errore);
    assert.equal(Boolean(state.uscito),!errore);
  }
});
