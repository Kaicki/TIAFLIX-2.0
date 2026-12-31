"use strict";
(function () {
if (!window.supabase) { document.body.textContent = "Sem conexão. Recarregue a página."; window.pronto = new Promise(function () {}); return; }
var sb = window.supabase.createClient(window.TIAFLIX.url, window.TIAFLIX.chave);
window.tiaflixSupabase = sb;
var admin = document.body.hasAttribute("data-admin");
function sair() { location.replace("login.html" + location.hash); }
sb.auth.onAuthStateChange(function (e) { if (e === "SIGNED_OUT") sair(); });
window.pronto = sb.auth.getUser().then(function (r) {
  var u = r.data && r.data.user;
  if (!u) { sair(); return new Promise(function () {}); }
  return sb.from("staff_roles").select("role,can_content,can_top10").eq("user_id", u.id).maybeSingle().then(function (s) {
    if (admin && !s.data) { location.replace("./"); return new Promise(function () {}); }
    return { user: u, staff: s.data };
  });
});
if (admin) window.pronto.then(function (c) {
  ["js/admin.js", "js/equipe.js"].forEach(function (src) {
    var t = document.createElement("script"); t.src = src; t.async = false; document.body.appendChild(t);
  });
  window.contexto = c;
});
})();
