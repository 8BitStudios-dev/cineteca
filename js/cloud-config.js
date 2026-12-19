/* Configurazione Supabase — progetto dedicato "cineteca".
   La anon key è PUBBLICA per design: i dati sono protetti dalle policy RLS
   (ognuno vede solo la propria riga). Non inserire mai qui la service_role key. */
const SUPABASE_URL = "https://ulkxkraltpxdjsbkiuti.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVsa3hrcmFsdHB4ZGpzYmtpdXRpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2MTUyNzIsImV4cCI6MjExMzE5MTI3Mn0.THdpL3o-jnUPS41HfFr0YWQlTRAqReL0Y096o2W5IjA";

/* Account unico di Cineteca. Non è un indirizzo reale: serve solo a
   Supabase per abbinare il codice di accesso all'account. */
const ACCESSO_EMAIL = "accesso@cineteca.invalid";
