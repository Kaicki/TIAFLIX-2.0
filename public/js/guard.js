"use strict";

(function () {
  if (!window.supabase) {
    document.body.textContent = "Sem conexão. Recarregue a página.";
    window.pronto = new Promise(function () {});
    return;
  }

  var sb = window.supabase.createClient(
    window.TIAFLIX.url,
    window.TIAFLIX.chave
  );

  window.tiaflixSupabase = sb;
  var admin = document.body.hasAttribute("data-admin");

  function sair() {
    location.replace("login.html" + location.hash);
  }

  sb.auth.onAuthStateChange(function (event) {
    if (event === "SIGNED_OUT") sair();
  });

  window.pronto = sb.auth.getUser().then(function (result) {
    var user = result.data && result.data.user;

    if (!user) {
      sair();
      return new Promise(function () {});
    }

    return sb.from("staff_roles")
      .select("role,can_content,can_top10")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(function (staffResult) {
        if (admin && !staffResult.data) {
          location.replace("./");
          return new Promise(function () {});
        }

        return {
          user: user,
          staff: staffResult.data
        };
      });
  });

  if (admin) {
    window.pronto.then(function (context) {
      window.contexto = context;

      [
        "js/admin.js",
        "js/equipe.js",
        "js/admin-layout.js"
      ].forEach(function (src) {
        var script = document.createElement("script");
        script.src = src + "?v=20261231-3";
        script.async = false;
        document.body.appendChild(script);
      });
    });
  }
})();
