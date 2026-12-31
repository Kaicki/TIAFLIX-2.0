"use strict";
(function () {
var URL_PROJETO = window.TIAFLIX.url, CHAVE = window.TIAFLIX.chave;

var $ = function (id) { return document.getElementById(id); };
var recuperando = /type=recovery/.test(location.hash);
var modo = "entrar", usuarioAtual = null;

if (!window.supabase) { $("carregando").textContent = "Sem conexão. Recarregue a página."; return; }
var sb = window.supabase.createClient(URL_PROJETO, CHAVE);

var TELAS = {
  entrar: ["Entrar", "Entrar"],
  cadastro: ["Criar conta", "Criar conta"],
  recuperar: ["Recuperar senha", "Enviar link"],
  redefinir: ["Nova senha", "Salvar senha"]
};

function aviso(texto, ok) { $("msg").textContent = texto || ""; $("msg").className = ok ? "ok" : ""; }

function tela(nova) {
  modo = nova;
  $("carregando").hidden = $("area").hidden = true;
  $("form").hidden = false;
  $("titulo").textContent = TELAS[nova][0];
  $("enviar").textContent = TELAS[nova][1];
  document.querySelectorAll("[data-em]").forEach(function (el) {
    el.hidden = el.dataset.em.split(" ").indexOf(nova) < 0;
  });
  $("senha").value = $("confirma").value = "";
  $("senha").autocomplete = nova === "entrar" ? "current-password" : "new-password";
  $("rotuloSenha").textContent = nova === "redefinir" ? "Nova senha" : "Senha";
  aviso("");
}

// Área protegida: só aparece depois que o servidor confirma a sessão.
function mostrarArea() { location.replace("./" + location.hash); return Promise.resolve(); }

function traduz(e) {
  var t = String(e && e.message || "").toLowerCase();
  if (t.indexOf("invalid login") > -1) return "E-mail ou senha incorretos.";
  if (t.indexOf("already registered") > -1) return "Este e-mail já tem conta. Volte e entre.";
  if (t.indexOf("rate limit") > -1) return "Muitas tentativas. Aguarde um pouco.";
  return "Não foi possível concluir: " + (e && e.message || "erro de conexão");
}

function validar(email, senha) {
  if (modo === "cadastro" && !$("nome").value.trim()) return "Informe seu nome.";
  if (modo !== "redefinir" && !/^\S+@\S+\.\S+$/.test(email)) return "Digite um e-mail válido.";
  if (modo === "entrar" && !senha) return "Digite sua senha.";
  if ((modo === "cadastro" || modo === "redefinir") && senha.length < 8) return "Use pelo menos 8 caracteres na senha.";
  if ((modo === "cadastro" || modo === "redefinir") && senha !== $("confirma").value) return "As senhas não são iguais.";
}

$("form").addEventListener("submit", function (ev) {
  ev.preventDefault();
  var email = $("email").value.trim(), senha = $("senha").value;
  var erro = validar(email, senha);
  if (erro) return aviso(erro);
  $("enviar").disabled = true;
  aviso("Aguarde...", true);
  var pedido =
    modo === "entrar" ? sb.auth.signInWithPassword({ email: email, password: senha }) :
    modo === "cadastro" ? sb.auth.signUp({ email: email, password: senha, options: { data: { name: $("nome").value.trim() } } }) :
    modo === "recuperar" ? sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }) :
    sb.auth.updateUser({ password: senha });
  pedido.then(function (r) {
    if (r.error) throw r.error;
    if (modo === "recuperar") return aviso("Se houver uma conta com esse e-mail, o link chegará em instantes.", true);
    if (modo === "cadastro" && !r.data.session) return aviso("Conta criada, mas o Supabase ainda exige confirmação de e-mail. Desligue Confirm email.");
    recuperando = false;
    return mostrarArea();
  }).catch(function (e) { aviso(traduz(e)); })
    .then(function () { $("enviar").disabled = false; });
});

document.querySelectorAll("[data-ir]").forEach(function (b) {
  b.addEventListener("click", function () { tela(b.dataset.ir); });
});
$("sair").addEventListener("click", function () { sb.auth.signOut(); });

sb.auth.onAuthStateChange(function (evento) {
  // setTimeout evita travar o cliente do Supabase dentro do próprio aviso
  setTimeout(function () {
    if (evento === "PASSWORD_RECOVERY") { recuperando = true; tela("redefinir"); }
    else if (evento === "SIGNED_OUT" && usuarioAtual) { usuarioAtual = null; tela("entrar"); }
  }, 0);
});

sb.auth.getSession().then(function (r) {
  if (recuperando && r.data.session) tela("redefinir");
  else if (r.data.session) return mostrarArea();
  else tela("entrar");
}).catch(function () { tela("entrar"); });
})();
