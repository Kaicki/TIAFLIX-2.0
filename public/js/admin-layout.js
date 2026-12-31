"use strict";

(function () {
  var $ = function (id) {
    return document.getElementById(id);
  };

  var nav = Array.prototype.slice.call(
    document.querySelectorAll("[data-page]")
  );

  var views = Array.prototype.slice.call(
    document.querySelectorAll("[data-view]")
  );

  function renderTop10() {
    var box = $("top10Overview");

    if (!box || !window.tiaflixSupabase) return;

    box.textContent = "Carregando ranking...";

    window.tiaflixSupabase
      .from("media_top10")
      .select("position,media_id,media_catalog(title,type)")
      .order("position")
      .then(function (result) {
        if (result.error) {
          box.textContent =
            "Não foi possível carregar o ranking: " +
            result.error.message;
          return;
        }

        var rows = result.data || [];
        var count = $("top10Count");

        if (count) {
          count.textContent = String(rows.length);
        }

        box.replaceChildren();

        if (!rows.length) {
          box.textContent =
            "Nenhum título foi adicionado ao Top 10 ainda.";
          return;
        }

        rows.forEach(function (item) {
          var row = document.createElement("div");
          row.className = "top10-row";

          var number = document.createElement("b");
          number.textContent = String(item.position).padStart(2, "0");

          var title = document.createElement("span");
          title.textContent =
            item.media_catalog &&
            item.media_catalog.title ||
            "Conteúdo";

          row.append(number, title);
          box.appendChild(row);
        });
      });
  }

  function go(page) {
    nav.forEach(function (button) {
      button.classList.toggle(
        "active",
        button.dataset.page === page
      );
    });

    views.forEach(function (view) {
      view.hidden = view.dataset.view !== page;
    });

    var team = $("equipe");

    if (team) {
      team.hidden = page !== "team";
    }

    if (page === "top10") {
      renderTop10();
    }

    var sidebar = $("sidebar");

    if (sidebar) {
      sidebar.classList.remove("open");
    }

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  nav.forEach(function (button) {
    button.addEventListener("click", function () {
      go(button.dataset.page);
    });
  });

  document.querySelectorAll("[data-go]").forEach(function (button) {
    button.addEventListener("click", function () {
      go(button.dataset.go);
    });
  });

  $("menuToggle") &&
    $("menuToggle").addEventListener("click", function () {
      $("sidebar").classList.toggle("open");
    });

  $("logoutBtn") &&
    $("logoutBtn").addEventListener("click", async function () {
      if (window.confirm("Deseja sair do painel?")) {
        await window.tiaflixSupabase.auth.signOut();
      }
    });

  $("globalSearch") &&
    $("globalSearch").addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        go("catalog");

        var filter = $("filter");

        if (filter) {
          filter.value = event.currentTarget.value;
          filter.dispatchEvent(
            new Event("input", { bubbles: true })
          );
        }
      }
    });

  go("overview");
})();
