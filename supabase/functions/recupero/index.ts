import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const sito = 'https://8bitstudios-dev.github.io/cineteca/';
const origine = new URL(sito).origin;
const headers = {
  'Access-Control-Allow-Origin': origine,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
};
const risposta = (status: number) => Response.json({ok:status === 200}, {status, headers});

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, {headers});
  if (req.method !== 'POST' || req.headers.get('origin') !== origine) return risposta(403);
  const api = Deno.env.get('RESEND_API_KEY');
  const mittente = Deno.env.get('CINETECA_FROM');
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    if (!api || !mittente) {
      const {error} = await admin.rpc('cineteca_richiedi_assistenza');
      return error ? risposta(503) : Response.json({assistita:true},{headers});
    }
    const {data:dest, error} = await admin.rpc('cineteca_destinatario_recupero').maybeSingle();
    if (error) return risposta(503);
    if (!dest) return risposta(429);
    const link = await admin.auth.admin.generateLink({type:'recovery',email:dest.account_email});
    const token = link.data?.properties?.hashed_token;
    if (link.error || !token || link.data.user?.id !== dest.titolare) return risposta(503);
    const url = sito + '?recupero=1#recupero=' + encodeURIComponent(token);
    const invio = await fetch('https://api.resend.com/emails', {
      method:'POST', headers:{Authorization:'Bearer '+api, 'Content-Type':'application/json'},
      body:JSON.stringify({from:mittente,to:[dest.destinazione],subject:'Cineteca · Recupera password',
        text:'Per scegliere un nuovo codice di accesso, apri questo link monouso in Safari:\n\n'+url+
          '\n\nSe non hai richiesto il recupero, ignora il messaggio. Il codice resta invariato.'})
    });
    return risposta(invio.ok ? 200 : 503);
  } catch { return risposta(503); }
});
