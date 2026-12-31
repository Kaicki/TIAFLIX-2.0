
// BANCO NOVO
window.TIAFLIX = {
  url: "https://gjaqcufvuqvvfvekotlv.supabase.co",
  chave: "sb_publishable_Unhro9DIkF0d-TD6JoJ24A_hNMUWZaK"
};

// BANCO ANTIGO
window.TIAFLIX_ANTIGO = {
  url: "https://iluxplveetejveswadkk.supabase.co",
  chave: "sb_publishable_k2BEU1jldefM3jzHaXeZxw_x5iOquB4"
};

if (window.supabase && window.supabase.createClient) {
  // Conexão principal: TIAFLIX 2.0
  window.tiaflixSupabase = window.supabase.createClient(
    window.TIAFLIX.url,
    window.TIAFLIX.chave
  );

  // Conexão secundária: banco antigo
  window.tiaflixSupabaseAntigo = window.supabase.createClient(
    window.TIAFLIX_ANTIGO.url,
    window.TIAFLIX_ANTIGO.chave,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    }
  );
}
