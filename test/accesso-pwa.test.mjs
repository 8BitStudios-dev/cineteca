import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../js/cloud.js', import.meta.url), 'utf8');
const code = '12345678-2222-4444-aaaa-123456789012';

function safari(verifica) {
  const elements = {};
  const el = key => elements[key] ||= {hidden:true, querySelector:el};
  const state = {};
  runInNewContext(script, {
    URL, URLSearchParams, SUPABASE_URL:'test', SUPABASE_ANON_KEY:'test',
    location:{href:'https://example.org/cineteca/?code='+code,search:'?code='+code},
    history:{replaceState:(_,__,url)=>state.url=url},
    navigator:{clipboard:{writeText:v=>state.copy=v}},
    document:{getElementById:el}, matchMedia:()=>({matches:false}),
    localStorage:{getItem:key=>verifica && key==='cineteca-auth-v3-code-verifier'},
    window:{supabase:{createClient(){state.client=true; throw Error('fine simulazione')}}},
    Profilo:{chiudi(){}}
  });
  return {state, el};
}

test('Safari senza verifica locale trasferisce il codice soltanto su richiesta', async () => {
  const {state,el}=safari(false);
  assert.deepEqual(state,{url:'https://example.org/cineteca/'});
  assert.equal(el('passaggio').hidden,false);
  await el('copia-accesso').onclick();
  assert.equal(state.copy,code);
});

test('Il browser di origine lascia a Supabase la gestione del link', () => {
  const {state,el}=safari(true);
  assert.equal(state.client,true);
  assert.equal(el('passaggio').hidden,true);
});
