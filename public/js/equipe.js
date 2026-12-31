"use strict";
(function () {
if (!window.contexto.staff || window.contexto.staff.role !== "owner") return;
var sb = window.tiaflixSupabase, $ = function (i) { return document.getElementById(i); };
$("equipe").hidden = false;
function item(texto, botao, acao) {
  var d = document.createElement("p"); d.textContent = texto + " ";
  if (botao) { var b = document.createElement("button"); b.className = "ghost"; b.textContent = botao; b.onclick = acao; d.appendChild(b); }
  return d;
}
function carregar() {
  sb.rpc("list_staff").then(function (r) {
    $("membros").replaceChildren.apply($("membros"), (r.data || []).map(function (m) {
      var p = m.role === "owner" ? "administrador principal" : [m.can_content && "catálogo", m.can_top10 && "Top 10"].filter(Boolean).join(" e ") || "sem permissões";
      return item(m.email + ": " + p, m.role !== "owner" && "Revogar", function () {
        if (confirm("Revogar o acesso de " + m.email + "?")) sb.rpc("revoke_staff", { p_user: m.user_id }).then(carregar);
      });
    }));
  });
  sb.from("audit_log").select("action,at").order("at", { ascending: false }).limit(15).then(function (r) {
    $("registro").replaceChildren.apply($("registro"), (r.data || []).map(function (l) { return item(new Date(l.at).toLocaleString("pt-BR") + " · " + l.action); }));
  });
}
$("addMembro").onclick = function () {
  sb.rpc("set_staff", { p_email: $("membroEmail").value, p_content: $("pCatalogo").checked, p_top10: $("pTop").checked })
    .then(function (r) { $("equipeMsg").textContent = r.error ? r.error.message : "Equipe atualizada."; carregar(); });
};
carregar();
})();
