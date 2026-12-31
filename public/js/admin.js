
"use strict";

/* =========================================
   TIAFLIX 2.0 — PAINEL ADMINISTRATIVO
   Banco utilizado: somente Supabase novo
========================================= */

(function () {
  const $ = id => document.getElementById(id);

  const sb = window.tiaflixSupabase;

  let currentFilter = "all";
  let cache = [];
  let editingData = {};
  let seasons = [];
  let currentSeason = 1;
  let top10Items = [];
  let loading = false;

  function message(id, text, error = false) {
    const el = $(id);
    if (!el) return;

    el.textContent = text;
    el.style.color = error ? "#ff5962" : "#55d68b";
  }

  function slugify(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  function driveValue(value) {
    const s = String(value || "").trim();
    if (!s) return "";

    const patterns = [
      /\/file\/d\/([a-zA-Z0-9_-]+)/,
      /\/document\/d\/([a-zA-Z0-9_-]+)/,
      /\/d\/([a-zA-Z0-9_-]+)/,
      /[?&]id=([a-zA-Z0-9_-]+)/
    ];

    for (const pattern of patterns) {
      const match = s.match(pattern);
      if (match) return match[1];
    }

    return s;
  }

  function genres(value) {
    if (Array.isArray(value)) return value.map(String);

    if (!value) return [];

    return String(value)
      .split(/[,;/|]/)
      .map(x => x.trim())
      .filter(Boolean);
  }

  function normalizeSeason(season) {
    const number = Number(
      season.temporada ??
      season.numero ??
      season.season ??
      1
    );

    const episodes =
      season.episodios ??
      season.episodes ??
      [];

    return {
      temporada: number,
      episodios: Array.isArray(episodes)
        ? episodes.map((ep, index) => ({
            numero: Number(
              ep.numero ??
              ep.episode ??
              index + 1
            ),
            titulo:
              ep.titulo ??
              ep.title ??
              `Episódio ${index + 1}`,
            descricao:
              ep.descricao ??
              ep.description ??
              "",
            imagem:
              ep.imagem ??
              ep.image ??
              "",
            duracao:
              ep.duracao ??
              ep.duration ??
              "",
            link: driveValue(
              ep.link ??
              ep.driveId ??
              ep.drive ??
              ep.url ??
              ""
            )
          }))
        : []
    };
  }

  function setButtonLoading(button, state, normalText) {
    if (!button) return;

    button.disabled = state;
    button.textContent = state
      ? "Aguarde..."
      : normalText;
  }

  function showDatabaseError(where, error) {
    console.error("TIAFLIX — " + where, error);

    const detail =
      error?.message ||
      error?.details ||
      String(error);

    message(
      "formMessage",
      where + ": " + detail,
      true
    );
  }

  /* =====================================
     CATÁLOGO
  ===================================== */

  async function loadCatalog() {
    const list = $("mediaList");

    if (list) {
      list.innerHTML =
        '<p class="muted">Carregando catálogo...</p>';
    }

    const { data, error } = await sb
      .from("media_catalog")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      if (list) {
        list.textContent =
          "Erro ao carregar catálogo: " + error.message;
      }

      showDatabaseError("Erro no catálogo", error);
      return false;
    }

    cache = data || [];

    const movies = cache.filter(
      item => item.type === "movie"
    ).length;

    const seriesCount = cache.filter(
      item => item.type === "series"
    ).length;

    if ($("movieCount")) {
      $("movieCount").textContent = movies;
    }

    if ($("seriesCount")) {
      $("seriesCount").textContent = seriesCount;
    }

    if ($("totalCount")) {
      $("totalCount").textContent = cache.length;
    }

    renderList();

    return true;
  }

  function renderList() {
    const container = $("mediaList");
    if (!container) return;

    const query = (
      $("filter")?.value || ""
    ).trim().toLowerCase();

    const items = cache.filter(item => {
      const matchesType =
        currentFilter === "all" ||
        item.type === currentFilter;

      const matchesText =
        String(item.title || "")
          .toLowerCase()
          .includes(query);

      return matchesType && matchesText;
    });

    container.replaceChildren();

    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "Nenhum conteúdo encontrado.";
      container.append(empty);
      return;
    }

    items.forEach(item => {
      const row = document.createElement("article");
      row.className = "media-item";

      const img = document.createElement("img");
      img.className = "thumb";
      img.alt = item.title || "";
      img.loading = "lazy";

      if (item.poster) {
        img.src = item.poster;
        img.onerror = () => {
          img.style.display = "none";
        };
      } else {
        img.style.display = "none";
      }

      const info = document.createElement("div");
      info.className = "media-info";

      const title = document.createElement("strong");
      title.textContent = item.title || "Sem título";

      const meta = document.createElement("small");
      meta.textContent =
        (item.type === "movie" ? "Filme" : "Série") +
        " · " +
        (item.year || "Ano não informado");

      info.append(title, meta);

      const actions = document.createElement("div");
      actions.className = "item-actions";

      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "ghost";
      edit.textContent = "Editar";
      edit.onclick = () => editItem(item);

      const del = document.createElement("button");
      del.type = "button";
      del.className = "delete";
      del.textContent = "Excluir";
      del.onclick = () => deleteItem(item);

      const topButton = document.createElement("button");
      topButton.type = "button";
      topButton.className = "ghost";
      topButton.textContent = isInTop10(item.id)
        ? "★ Top 10"
        : "＋ Top 10";

      topButton.onclick = () => openTop10Position(item);

      actions.append(edit, del, topButton);
      row.append(img, info, actions);
      container.append(row);
    });
  }

  /* =====================================
     TOP 10
  ===================================== */

  function isInTop10(mediaId) {
    return top10Items.some(
      item => String(item.media_id) === String(mediaId)
    );
  }

  function getTop10Position(mediaId) {
    const item = top10Items.find(
      x => String(x.media_id) === String(mediaId)
    );

    return item ? Number(item.position) : null;
  }

  async function loadTop10() {
    const { data, error } = await sb
      .from("media_top10")
      .select("position,media_id")
      .order("position", { ascending: true });

    if (error) {
      console.error("Erro ao carregar Top 10:", error);

      top10Items = [];

      if ($("top10Count")) {
        $("top10Count").textContent = "!";
      }

      return false;
    }

    top10Items = data || [];

    if ($("top10Count")) {
      $("top10Count").textContent = top10Items.length;
    }

    renderList();

    return true;
  }

  function closeTop10Modal() {
    $("top10PositionModal")?.remove();
  }

  function openTop10Position(item) {
    closeTop10Modal();

    const currentPosition = getTop10Position(item.id);

    const modal = document.createElement("div");
    modal.id = "top10PositionModal";

    modal.style.cssText = `
      position:fixed;
      inset:0;
      z-index:99999;
      background:rgba(0,0,0,.88);
      display:flex;
      align-items:center;
      justify-content:center;
      padding:18px;
    `;

    const box = document.createElement("div");
    box.style.cssText = `
      width:100%;
      max-width:390px;
      background:#111;
      border:1px solid #e50914;
      border-radius:14px;
      padding:22px;
      color:white;
    `;

    const heading = document.createElement("h2");
    heading.textContent = "Adicionar ao Top 10";
    heading.style.color = "#e50914";

    const description = document.createElement("p");
    description.textContent =
      `Escolha a posição de "${item.title}".`;

    const select = document.createElement("select");
    select.style.cssText =
      "width:100%;padding:13px;background:#222;color:white;border:1px solid #444;border-radius:8px;margin:12px 0";

    for (let position = 1; position <= 10; position++) {
      const existing = top10Items.find(
        x => Number(x.position) === position
      );

      const existingMedia = existing
        ? cache.find(
            x => String(x.id) === String(existing.media_id)
          )
        : null;

      const option = document.createElement("option");
      option.value = position;

      option.textContent = existingMedia
        ? `${position}º — ${existingMedia.title}`
        : `${position}º — Vazio`;

      if (currentPosition === position) {
        option.selected = true;
      }

      select.append(option);
    }

    const warning = document.createElement("p");
    warning.textContent =
      "A posição escolhida será ocupada pelo título selecionado.";
    warning.style.cssText =
      "color:#999;font-size:12px;line-height:1.5";

    const buttons = document.createElement("div");
    buttons.style.cssText =
      "display:flex;gap:10px;margin-top:15px";

    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "ghost";
    cancel.textContent = "Cancelar";
    cancel.style.flex = "1";
    cancel.onclick = closeTop10Modal;

    const confirmButton = document.createElement("button");
    confirmButton.type = "button";
    confirmButton.className = "primary";
    confirmButton.textContent = "Confirmar";
    confirmButton.style.flex = "1";

    confirmButton.onclick = () =>
      saveTop10Position(
        item,
        Number(select.value),
        confirmButton
      );

    buttons.append(cancel, confirmButton);

    box.append(
      heading,
      description,
      select,
      warning,
      buttons
    );

    modal.append(box);

    modal.onclick = event => {
      if (event.target === modal) {
        closeTop10Modal();
      }
    };

    document.body.append(modal);
  }

  async function saveTop10Position(item, position, button) {
    if (
      !Number.isInteger(position) ||
      position < 1 ||
      position > 10
    ) {
      alert("Posição inválida.");
      return;
    }

    button.disabled = true;
    button.textContent = "Salvando...";

    try {
      const existingForMedia = top10Items.find(
        x => String(x.media_id) === String(item.id)
      );

      if (
        existingForMedia &&
        Number(existingForMedia.position) !== position
      ) {
        const { error } = await sb
          .from("media_top10")
          .delete()
          .eq("media_id", item.id);

        if (error) throw error;
      }

      const { error } = await sb
        .from("media_top10")
        .upsert(
          {
            position,
            media_id: item.id,
            updated_at: new Date().toISOString()
          },
          {
            onConflict: "position"
          }
        );

      if (error) throw error;

      await loadTop10();
      closeTop10Modal();

      alert(
        `Conteúdo salvo na posição ${position} do Top 10.`
      );

    } catch (error) {
      console.error("Erro no Top 10:", error);

      alert(
        "Erro ao salvar Top 10: " +
        (error.message || String(error))
      );

      button.disabled = false;
      button.textContent = "Confirmar";
    }
  }

  /* =====================================
     TEMPORADAS E EPISÓDIOS
  ===================================== */

  function getSeason(number) {
    return seasons.find(
      season =>
        Number(season.temporada) === Number(number)
    );
  }

  function renderSeasonSelect() {
    const select = $("seasonSelect");
    if (!select) return;

    select.replaceChildren();

    seasons
      .slice()
      .sort((a, b) => a.temporada - b.temporada)
      .forEach(season => {
        const option = document.createElement("option");
        option.value = season.temporada;
        option.textContent =
          `Temporada ${season.temporada}`;
        select.append(option);
      });

    select.value = String(currentSeason);
  }

  function loadSeason(number) {
    currentSeason = Math.max(1, Number(number) || 1);

    if (!getSeason(currentSeason)) {
      seasons.push({
        temporada: currentSeason,
        episodios: []
      });
    }

    renderSeasonSelect();
    renderEpisodes();
  }

  function renderEpisodes() {
    const container = $("episodesList");
    if (!container) return;

    const season = getSeason(currentSeason);

    container.replaceChildren();

    if (!season) return;

    season.episodios.forEach((episode, index) => {
      const card = document.createElement("article");
      card.className = "episode-card";

      const heading = document.createElement("div");
      heading.className = "episode-heading";

      const title = document.createElement("strong");
      title.textContent = `Episódio ${index + 1}`;

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "delete";
      remove.textContent = "Excluir";

      remove.onclick = () => {
        season.episodios.splice(index, 1);
        renderEpisodes();
      };

      heading.append(title, remove);

      const fields = document.createElement("div");
      fields.className = "episode-fields";

      function createInput(
        labelText,
        value,
        placeholder,
        type = "text"
      ) {
        const label = document.createElement("label");
        label.textContent = labelText;

        const input = document.createElement("input");
        input.type = type;
        input.value = value || "";
        input.placeholder = placeholder || "";

        label.append(input);

        return { label, input };
      }

      const name = createInput(
        "Título do episódio",
        episode.titulo,
        `Episódio ${index + 1}`
      );

      const link = createInput(
        "Link ou ID do Google Drive",
        episode.link,
        "Link do vídeo"
      );

      const image = createInput(
        "Imagem do episódio",
        episode.imagem,
        "URL da imagem",
        "url"
      );

      const duration = createInput(
        "Duração",
        episode.duracao,
        "Ex.: 25 min"
      );

      const description = document.createElement("label");
      description.textContent = "Descrição";

      const textarea = document.createElement("textarea");
      textarea.rows = 2;
      textarea.value = episode.descricao || "";

      description.append(textarea);

      name.input.oninput = () => {
        episode.titulo = name.input.value;
      };

      link.input.oninput = () => {
        episode.link = link.input.value;
      };

      image.input.oninput = () => {
        episode.imagem = image.input.value;
      };

      duration.input.oninput = () => {
        episode.duracao = duration.input.value;
      };

      textarea.oninput = () => {
        episode.descricao = textarea.value;
      };

      fields.append(
        name.label,
        link.label,
        image.label,
        duration.label,
        description
      );

      card.append(heading, fields);
      container.append(card);
    });

    if ($("episodeCount")) {
      $("episodeCount").textContent =
        `${season.episodios.length} episódio(s)`;
    }
  }

  function addEpisode() {
    const season = getSeason(currentSeason);
    if (!season) return;

    const number = season.episodios.length + 1;

    season.episodios.push({
      numero: number,
      titulo: `Episódio ${number}`,
      descricao: "",
      imagem: "",
      duracao: "",
      link: ""
    });

    renderEpisodes();
  }

  function initializeSeasons(data) {
    const source = Array.isArray(data?.temporadas)
      ? data.temporadas
      : Array.isArray(data?.seasons)
        ? data.seasons
        : [];

    seasons = source.map(normalizeSeason);

    const seen = new Set();

    seasons = seasons.filter(season => {
      if (seen.has(season.temporada)) return false;

      seen.add(season.temporada);
      return true;
    });

    currentSeason = 1;

    if (!getSeason(1)) {
      seasons.push({
        temporada: 1,
        episodios: []
      });
    }

    if ($("seasonNumber")) {
      $("seasonNumber").value = 1;
    }

    renderSeasonSelect();
    renderEpisodes();
  }

  /* =====================================
     TIPO DE CONTEÚDO
  ===================================== */

  function updateTypeFields() {
    const isSeries = $("mediaType").value === "series";

    $("seriesEditor").hidden = !isSeries;
    $("movieFields").hidden = isSeries;

    $("videoUrl").type = "text";
  }

  /* =====================================
     FORMULÁRIO
  ===================================== */

  function clearForm() {
    $("mediaForm").reset();

    $("mediaId").value = "";
    $("formHeading").textContent = "Adicionar título";
    $("cancelEdit").hidden = true;

    editingData = {};

    initializeSeasons(null);
    updateTypeFields();

    message("formMessage", "");
  }

  function editItem(item) {
    $("mediaId").value = item.id;
    $("mediaType").value = item.type;

    $("title").value = item.title || "";
    $("description").value = item.description || "";
    $("year").value = item.year || "";

    $("category").value = item.category || "";
    $("poster").value = item.poster || "";
    $("backdrop").value = item.backdrop || "";
    $("videoUrl").value = item.video_url || "";
    $("duration").value = item.duration || "";
    $("featured").checked = !!item.featured;

    editingData = item.data || {};

    initializeSeasons(editingData);
    updateTypeFields();

    $("formHeading").textContent = "Editar conteúdo";
    $("cancelEdit").hidden = false;

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  function buildOriginal(type, title, category) {
    const common = {
      ...editingData,

      id: editingData.id || slugify(title),
      titulo: title,
      ano: $("year").value.trim(),
      genero: category,
      duracao: $("duration").value.trim(),
      descricao: $("description").value.trim(),
      capa: $("poster").value.trim(),
      banner: $("backdrop").value.trim(),
      destaque: $("featured").checked
    };

    if (type === "series") {
      const savedSeasons = seasons
        .slice()
        .sort((a, b) => a.temporada - b.temporada)
        .map(season => ({
          temporada: Number(season.temporada),

          episodios: season.episodios.map(
            (episode, index) => ({
              numero: index + 1,
              titulo: String(
                episode.titulo || ""
              ).trim(),
              descricao: episode.descricao || "",
              imagem: episode.imagem || "",
              duracao: episode.duracao || "",
              link: driveValue(episode.link)
            })
          )
        }));

      return {
        ...common,
        link:
          savedSeasons[0]?.episodios[0]?.link || "",
        temporadas: savedSeasons
      };
    }

    return {
      ...common,
      link: driveValue($("videoUrl").value)
    };
  }

  /* =====================================
     SALVAR CONTEÚDO
  ===================================== */

  async function saveContent(event) {
    event.preventDefault();

    if (loading) return;

    const id = $("mediaId").value.trim();
    const title = $("title").value.trim();
    const type = $("mediaType").value;
    const category = genres($("category").value);

    if (!title) {
      message("formMessage", "Informe o título.", true);
      return;
    }

    if (!["movie", "series"].includes(type)) {
      message("formMessage", "Tipo inválido.", true);
      return;
    }

    if (
      type === "movie" &&
      !String($("videoUrl").value).trim()
    ) {
      message(
        "formMessage",
        "Informe o link ou ID do filme.",
        true
      );
      return;
    }

    if (type === "series") {
      const hasEpisodes = seasons.some(
        season => season.episodios.length > 0
      );

      if (!hasEpisodes) {
        message(
          "formMessage",
          "Adicione pelo menos um episódio.",
          true
        );
        return;
      }

      for (const season of seasons) {
        for (
          let index = 0;
          index < season.episodios.length;
          index++
        ) {
          const episode = season.episodios[index];

          if (!String(episode.titulo || "").trim()) {
            message(
              "formMessage",
              `Informe o título do episódio ${index + 1}.`,
              true
            );
            return;
          }

          if (!String(episode.link || "").trim()) {
            message(
              "formMessage",
              `Informe o link do episódio ${index + 1}.`,
              true
            );
            return;
          }
        }
      }
    }

    const original = buildOriginal(
      type,
      title,
      category
    );

    const externalKey =
      editingData.external_key ||
      slugify(title);

    const payload = {
      type,
      title,
      description: original.descricao,
      year: original.ano,
      category: category.join(", "),
      poster: original.capa,
      backdrop: original.banner,
      video_url: original.link || "",
      duration: original.duracao,
      featured: original.destaque,
      external_key: externalKey,
      data: original
    };

    const submitButton =
      $("mediaForm").querySelector('[type="submit"]');

    loading = true;
    setButtonLoading(
      submitButton,
      true,
      "Salvar conteúdo"
    );

    message(
      "formMessage",
      id
        ? "Salvando alterações..."
        : "Cadastrando conteúdo..."
    );

    try {
      let result;

      if (id) {
        result = await sb
          .from("media_catalog")
          .update(payload)
          .eq("id", id)
          .select()
          .maybeSingle();
      } else {
        result = await sb
          .from("media_catalog")
          .insert(payload)
          .select()
          .single();
      }

      if (result.error) throw result.error;

      if (id && !result.data) {
        throw new Error(
          "O registro não foi atualizado. Verifique as permissões."
        );
      }

      await loadCatalog();
      await loadTop10();

      clearForm();

      message(
        "formMessage",
        id
          ? "Alterações salvas com sucesso!"
          : "Conteúdo cadastrado com sucesso!"
      );

    } catch (error) {
      showDatabaseError("Erro ao salvar conteúdo", error);
    } finally {
      loading = false;

      setButtonLoading(
        submitButton,
        false,
        "Salvar conteúdo"
      );
    }
  }

  /* =====================================
     EXCLUIR CONTEÚDO
  ===================================== */

  async function deleteItem(item) {
    if (
      !confirm(
        `Deseja excluir "${item.title}" do catálogo?`
      )
    ) return;

    try {
      const { error } = await sb
        .from("media_catalog")
        .delete()
        .eq("id", item.id);

      if (error) throw error;

      if ($("mediaId").value === item.id) {
        clearForm();
      }

      await loadCatalog();
      await loadTop10();

      message(
        "formMessage",
        "Conteúdo excluído com sucesso."
      );

    } catch (error) {
      showDatabaseError("Erro ao excluir conteúdo", error);
    }
  }

  /* =====================================
     FILTROS
  ===================================== */

  function initializeFilters() {
    $("filter")?.addEventListener(
      "input",
      renderList
    );

    document.querySelectorAll(".tab").forEach(button => {
      button.addEventListener("click", () => {
        document.querySelectorAll(".tab").forEach(tab => {
          tab.classList.remove("active");
        });

        button.classList.add("active");
        currentFilter = button.dataset.filter;

        renderList();
      });
    });
  }

  /* =====================================
     IMPORTAÇÃO JSON
  ===================================== */

  function extractRecords(json) {
    if (Array.isArray(json)) return json;

    if (json && typeof json === "object") {
      const keys = [
        "filmes",
        "series",
        "movies",
        "items",
        "catalogo",
        "catalog",
        "data",
        "results"
      ];

      for (const key of keys) {
        if (Array.isArray(json[key])) {
          return json[key];
        }
      }
    }

    throw new Error(
      "Não foi encontrada uma lista de conteúdos no JSON."
    );
  }

  function normalizeRecord(record, type, index) {
    const title = String(
      record.titulo ||
      record.title ||
      record.name ||
      record.nome ||
      `Sem título ${index + 1}`
    );

    const category = genres(
      record.genero ??
      record.genres ??
      record.category ??
      record.categoria
    );

    const poster = String(
      record.capa ??
      record.poster ??
      record.thumbnail ??
      record.imagem ??
      ""
    );

    const backdrop = String(
      record.banner ??
      record.backdrop ??
      record.fundo ??
      record.background ??
      ""
    );

    let video = driveValue(
      record.link ??
      record.video_url ??
      record.driveUrl ??
      record.driveId ??
      record.url ??
      ""
    );

    const data = {
      ...record,
      titulo: title
    };

    if (type === "series") {
      const sourceSeasons =
        record.temporadas ??
        record.seasons ??
        [];

      data.temporadas = Array.isArray(sourceSeasons)
        ? sourceSeasons.map(normalizeSeason)
        : [];

      if (!video && data.temporadas[0]) {
        video =
          data.temporadas[0].episodios[0]?.link || "";
      }
    }

    return {
      type,
      title,
      description: String(
        record.descricao ??
        record.description ??
        record.sinopse ??
        ""
      ),
      year: String(
        record.ano ??
        record.year ??
        ""
      ),
      category: category.join(", "),
      poster,
      backdrop,
      video_url: video,
      duration: String(
        record.duracao ??
        record.duration ??
        ""
      ),
      featured: Boolean(
        record.destaque ??
        record.featured ??
        false
      ),
      external_key:
        slugify(record.id ?? record.slug ?? title) ||
        `${type}-${index}`,
      data
    };
  }

  async function importFile(file, type) {
    const json = JSON.parse(await file.text());
    const records = extractRecords(json);

    const rows = records.map(
      (record, index) =>
        normalizeRecord(record, type, index)
    );

    const batchSize = 50;

    for (
      let index = 0;
      index < rows.length;
      index += batchSize
    ) {
      const batch = rows.slice(
        index,
        index + batchSize
      );

      const { error } = await sb
        .from("media_catalog")
        .upsert(batch, {
          onConflict: "type,external_key"
        });

      if (error) throw error;
    }

    return rows.length;
  }

  async function importCatalog() {
    const button = $("importBtn");

    const movies = $("moviesJson").files[0];
    const seriesFile = $("seriesJson").files[0];

    if (!movies && !seriesFile) {
      message(
        "importMessage",
        "Selecione pelo menos um arquivo JSON.",
        true
      );
      return;
    }

    setButtonLoading(button, true, "Importar arquivos");

    message(
      "importMessage",
      "Iniciando importação..."
    );

    try {
      let count = 0;

      if (movies) {
        message(
          "importMessage",
          "Importando filmes..."
        );

        count += await importFile(movies, "movie");
      }

      if (seriesFile) {
        message(
          "importMessage",
          "Importando séries..."
        );

        count += await importFile(seriesFile, "series");
      }

      await loadCatalog();
      await loadTop10();

      message(
        "importMessage",
        `${count} conteúdos processados com sucesso.`
      );

    } catch (error) {
      console.error("Erro na importação:", error);

      message(
        "importMessage",
        "Falha na importação: " +
          (error.message || String(error)),
        true
      );
    } finally {
      setButtonLoading(
        button,
        false,
        "Importar arquivos"
      );
    }
  }

  /* =====================================
     EVENTOS
  ===================================== */

  function initializeEvents() {
    $("mediaForm")?.addEventListener(
      "submit",
      saveContent
    );

    $("cancelEdit")?.addEventListener(
      "click",
      clearForm
    );

    $("mediaType")?.addEventListener(
      "change",
      updateTypeFields
    );

    $("addEpisode")?.addEventListener(
      "click",
      addEpisode
    );

    $("newSeason")?.addEventListener("click", () => {
      const next =
        Math.max(
          0,
          ...seasons.map(
            season => Number(season.temporada) || 0
          )
        ) + 1;

      loadSeason(next);

      $("seasonNumber").value = next;
    });

    $("seasonSelect")?.addEventListener(
      "change",
      () => {
        const number = Number(
          $("seasonSelect").value
        );

        $("seasonNumber").value = number;
        loadSeason(number);
      }
    );

    $("seasonNumber")?.addEventListener(
      "change",
      () => {
        loadSeason($("seasonNumber").value);
      }
    );

    $("importBtn")?.addEventListener(
      "click",
      importCatalog
    );

    initializeFilters();
  }

  /* =====================================
     INICIALIZAÇÃO
  ===================================== */

  async function initialize() {
    if (!sb) {
      message(
        "formMessage",
        "Supabase não foi inicializado. Verifique config.js e guard.js.",
        true
      );

      if ($("mediaList")) {
        $("mediaList").textContent =
          "Banco de dados indisponível.";
      }

      return;
    }

    initializeEvents();
    initializeSeasons(null);
    updateTypeFields();

    const catalogLoaded = await loadCatalog();
    const top10Loaded = await loadTop10();

    if (!catalogLoaded || !top10Loaded) {
      console.error(
        "TIAFLIX: inicialização concluída com falhas de consulta."
      );
    }
  }

  initialize();

})();
