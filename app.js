
/* =====================================================
   PLAYZONE – Hauptfunktionen
   ===================================================== */

(() => {
  "use strict";

  // Supabase-Konfiguration aus config.js lesen
  const config = window.PLAYZONE_CONFIG || window.CONFIG || {};

  const supabaseUrl =
    config.SUPABASE_URL ||
    config.supabaseUrl ||
    (typeof SUPABASE_URL !== "undefined" ? SUPABASE_URL : "");

  const supabaseKey =
    config.SUPABASE_ANON_KEY ||
    config.supabaseAnonKey ||
    config.ANON_KEY ||
    (typeof SUPABASE_ANON_KEY !== "undefined" ? SUPABASE_ANON_KEY : "");

  const bucket =
    config.STORAGE_BUCKET ||
    config.storageBucket ||
    "game-thumbnails";

  const $ = (id) => document.getElementById(id);

  if (!supabaseUrl || !supabaseKey || !window.supabase) {
    console.error("PLAYZONE: Supabase-Konfiguration fehlt.");
    alert("Supabase konnte nicht geladen werden. Bitte config.js überprüfen.");
    return;
  }

  const db = window.supabase.createClient(supabaseUrl, supabaseKey);

  let games = [];
  let currentUser = null;
  let isAdmin = false;
  let editingGameId = null;

  const FAVORITES_KEY = "playzone_favorites";

  // -----------------------------------------------------
  // Hilfsfunktionen
  // -----------------------------------------------------

  function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function showMessage(element, message, success = false) {
    if (!element) return;
    element.textContent = message;
    element.style.color = success ? "#55e6a5" : "#ff7777";
  }

  function toast(message) {
    const element = $("toast");
    if (!element) return;

    element.textContent = message;
    element.classList.add("show");

    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
      element.classList.remove("show");
    }, 2600);
  }

  function getFavorites() {
    try {
      return JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function saveFavorites(favorites) {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  }

  function formatNumber(value) {
    return new Intl.NumberFormat("de-DE").format(value || 0);
  }

  // -----------------------------------------------------
  // Spiele laden
  // -----------------------------------------------------

  async function loadGames() {
    const { data, error } = await db
      .from("games")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Fehler beim Laden der Spiele:", error);
      toast("Spiele konnten nicht geladen werden.");
      return;
    }

    games = data || [];
    renderGames();
    renderAdminGameList();
    updateBasicStats();
  }

  // -----------------------------------------------------
  // Kategorien und Filter
  // -----------------------------------------------------

  function updateCategories() {
    const select = $("categoryFilter");
    if (!select) return;

    const selected = select.value;
    const categories = [...new Set(
      games.map(game => game.category || "Sonstiges")
    )].sort((a, b) => a.localeCompare(b, "de"));

    select.innerHTML =
      '<option value="">Alle Kategorien</option>' +
      categories.map(category =>
        `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`
      ).join("");

    if (categories.includes(selected)) {
      select.value = selected;
    }
  }

  function getFilteredGames() {
    const search = ($("searchInput")?.value || "").trim().toLowerCase();
    const category = $("categoryFilter")?.value || "";
    const favoritesOnly = $("favoritesOnly")?.checked || false;
    const favorites = getFavorites();

    return games.filter(game => {
      const title = (game.title || "").toLowerCase();
      const description = (game.description || "").toLowerCase();
      const gameCategory = game.category || "Sonstiges";

      const matchesSearch =
        title.includes(search) || description.includes(search);

      const matchesCategory =
        !category || gameCategory === category;

      const matchesFavorites =
        !favoritesOnly || favorites.includes(game.id);

      return matchesSearch && matchesCategory && matchesFavorites;
    });
  }

  // -----------------------------------------------------
  // Spiele anzeigen
  // -----------------------------------------------------

  function renderGames() {
    updateCategories();

    const grid = $("gameGrid");
    if (!grid) return;

    const filtered = getFilteredGames();
    const favorites = getFavorites();

    grid.innerHTML = filtered.map(game => {
      const favorite = favorites.includes(game.id);
      const image = game.thumbnail_url
        ? `<img src="${escapeHTML(game.thumbnail_url)}" alt="" loading="lazy">`
        : `<div class="game-placeholder">🎮</div>`;

      return `
        <article class="game-card" data-game-id="${escapeHTML(game.id)}">
          <div class="game-image">
            ${image}
            <button class="favorite-button ${favorite ? "active" : ""}"
              data-favorite="${escapeHTML(game.id)}"
              aria-label="Favorit">
              ${favorite ? "★" : "☆"}
            </button>
          </div>
          <div class="game-card-content">
            <span class="game-category">${escapeHTML(game.category || "Sonstiges")}</span>
            <h3>${escapeHTML(game.title)}</h3>
            <p>${escapeHTML(game.description || "")}</p>
            <a class="play-button"
              href="${escapeHTML(game.url)}"
              target="_blank"
              rel="noopener noreferrer"
              data-play="${escapeHTML(game.id)}">
              Spielen
            </a>
          </div>
        </article>
      `;
    }).join("");

    const empty = $("emptyState");
    if (empty) empty.hidden = filtered.length > 0;

    const count = $("libraryCount");
    if (count) count.textContent = formatNumber(games.length);
  }

  // -----------------------------------------------------
  // Favoriten
  // -----------------------------------------------------

  function toggleFavorite(id) {
    let favorites = getFavorites();

    if (favorites.includes(id)) {
      favorites = favorites.filter(item => item !== id);
      toast("Aus Favoriten entfernt.");
    } else {
      favorites.push(id);
      toast("Zu Favoriten hinzugefügt.");
    }

    saveFavorites(favorites);
    renderGames();
  }

  // -----------------------------------------------------
  // Spielaufrufe und Statistiken
  // -----------------------------------------------------

  async function recordGameView(id) {
    const { error } = await db.rpc("record_game_view", {
      p_game_id: id
    });

    if (error) {
      console.warn("Aufrufstatistik nicht verfügbar:", error.message);
    }
  }

  function updateBasicStats() {
    const categories = new Set(
      games.map(game => game.category || "Sonstiges")
    );

    if ($("statGames")) {
      $("statGames").textContent = formatNumber(games.length);
    }

    if ($("statCategories")) {
      $("statCategories").textContent = formatNumber(categories.size);
    }
  }

  async function loadAdminStats() {
    if (!isAdmin) return;

    const { data, error } = await db.rpc("get_admin_stats");

    if (error) {
      console.warn("Statistik-Funktion noch nicht eingerichtet:", error.message);
      return;
    }

    if (!data) return;

    const stats = Array.isArray(data) ? data[0] : data;
    if (!stats) return;

    if ($("statViews")) {
      $("statViews").textContent = formatNumber(stats.total_views);
    }

    if ($("adminStats")) {
      $("adminStats").innerHTML = `
        <p>Aufrufe insgesamt: <strong>${formatNumber(stats.total_views)}</strong></p>
        <p>Spiele insgesamt: <strong>${formatNumber(stats.total_games)}</strong></p>
        <p>Kategorien: <strong>${formatNumber(stats.total_categories)}</strong></p>
        <p>Meistgespieltes Spiel: <strong>${escapeHTML(stats.top_game || "Noch keine Daten")}</strong></p>
        <p>Beliebteste Kategorie: <strong>${escapeHTML(stats.top_category || "Noch keine Daten")}</strong></p>
      `;
    }
  }

  // -----------------------------------------------------
  // Admin-Berechtigung
  // -----------------------------------------------------

  async function checkAdmin(user) {
    if (!user) return false;

    const { data, error } = await db
      .from("admin_users")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Admin-Prüfung fehlgeschlagen:", error);
      return false;
    }

    return !!data;
  }

  async function updateAuthState() {
    const { data } = await db.auth.getSession();
    currentUser = data.session?.user || null;
    isAdmin = currentUser ? await checkAdmin(currentUser) : false;

    const loginForm = $("loginForm");
    const adminPanel = $("adminPanel");
    const identity = $("adminIdentity");

    if (loginForm) loginForm.hidden = isAdmin;
    if (adminPanel) adminPanel.hidden = !isAdmin;

    if (identity) {
      identity.textContent = isAdmin
        ? `Angemeldet: ${currentUser.email}`
        : "";
    }

    if (isAdmin) {
      await loadAdminStats();
      renderAdminGameList();
    }
  }

  // -----------------------------------------------------
  // Login und Logout
  // -----------------------------------------------------

  $("loginForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    const email = $("loginEmail")?.value.trim();
    const password = $("loginPassword")?.value;

    showMessage($("loginMessage"), "Anmeldung läuft ...");

    const { error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      showMessage($("loginMessage"), error.message);
      return;
    }

    await updateAuthState();

    if (!isAdmin) {
      await db.auth.signOut();
      await updateAuthState();
      showMessage($("loginMessage"), "Dieses Konto ist kein Administrator.");
      return;
    }

    showMessage($("loginMessage"), "Erfolgreich angemeldet.", true);
    toast("Admin-Anmeldung erfolgreich.");
  });

  $("logoutButton")?.addEventListener("click", async () => {
    await db.auth.signOut();
    currentUser = null;
    isAdmin = false;
    await updateAuthState();
    toast("Abgemeldet.");
  });

  db.auth.onAuthStateChange(() => {
    setTimeout(updateAuthState, 0);
  });

  // -----------------------------------------------------
  // Admin-Fenster
  // -----------------------------------------------------

  $("adminOpen")?.addEventListener("click", () => {
    $("adminModal")?.classList.add("open");
    $("adminModal")?.removeAttribute("hidden");
  });

  $("adminClose")?.addEventListener("click", () => {
    $("adminModal")?.classList.remove("open");
  });

  $("adminModal")?.addEventListener("click", event => {
    if (event.target === $("adminModal")) {
      $("adminModal").classList.remove("open");
    }
  });

  // -----------------------------------------------------
  // Thumbnail hochladen
  // -----------------------------------------------------

  async function uploadThumbnail(file) {
    if (!file) return null;

    if (!file.type.startsWith("image/")) {
      throw new Error("Bitte eine Bilddatei auswählen.");
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Das Bild darf maximal 5 MB groß sein.");
    }

    const extension = file.name.split(".").pop().toLowerCase();
    const path = `${crypto.randomUUID()}.${extension}`;

    const { error } = await db.storage
      .from(bucket)
      .upload(path, file, {
        cacheControl: "3600",
        upsert: false
      });

    if (error) throw error;

    const { data } = db.storage
      .from(bucket)
      .getPublicUrl(path);

    return data.publicUrl;
  }

  // -----------------------------------------------------
  // Spiel speichern / bearbeiten
  // -----------------------------------------------------

  $("gameForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!isAdmin) {
      showMessage($("gameMessage"), "Keine Administrator-Berechtigung.");
      return;
    }

    const title = $("gameTitle")?.value.trim();
    const description = $("gameDescription")?.value.trim();
    const url = $("gameUrl")?.value.trim();
    const category = $("gameCategory")?.value || "Sonstiges";
    const file = $("gameThumbnail")?.files?.[0];

    if (!title || !url) {
      showMessage($("gameMessage"), "Titel und Spiele-URL sind erforderlich.");
      return;
    }

    try {
      new URL(url);
    } catch {
      showMessage($("gameMessage"), "Bitte eine gültige URL eingeben.");
      return;
    }

    const saveButton = $("saveGameButton");
    if (saveButton) saveButton.disabled = true;

    showMessage($("gameMessage"), "Speichern läuft ...");

    try {
      let thumbnailUrl = null;

      if (file) {
        thumbnailUrl = await uploadThumbnail(file);
      } else if (editingGameId) {
        thumbnailUrl = games.find(game => game.id === editingGameId)?.thumbnail_url || null;
      }

      const gameData = {
        title,
        description,
        url,
        category,
        thumbnail_url: thumbnailUrl
      };

      let result;

      if (editingGameId) {
        result = await db
          .from("games")
          .update(gameData)
          .eq("id", editingGameId);
      } else {
        result = await db
          .from("games")
          .insert(gameData);
      }

      if (result.error) throw result.error;

      $("gameForm")?.reset();
      editingGameId = null;

      if ($("gameId")) $("gameId").value = "";
      if ($("gameFormTitle")) $("gameFormTitle").textContent = "Spiel hinzufügen";
      if ($("saveGameButton")) $("saveGameButton").textContent = "Spiel speichern";

      showMessage($("gameMessage"), "Spiel erfolgreich gespeichert.", true);

      await loadGames();
      await loadAdminStats();

      toast("Spiel gespeichert.");
    } catch (error) {
      console.error(error);
      showMessage($("gameMessage"), error.message || "Fehler beim Speichern.");
    } finally {
      if (saveButton) saveButton.disabled = false;
    }
  });

  // -----------------------------------------------------
  // Admin-Spieleliste
  // -----------------------------------------------------

  function renderAdminGameList() {
    const list = $("adminGameList");
    if (!list) return;

    if (!isAdmin) {
      list.innerHTML = "";
      return;
    }

    list.innerHTML = games.map(game => `
      <div class="admin-game-item">
        <div>
          <strong>${escapeHTML(game.title)}</strong>
          <small>${escapeHTML(game.category || "Sonstiges")}</small>
        </div>
        <div class="admin-game-actions">
          <button type="button" data-edit="${escapeHTML(game.id)}">Bearbeiten</button>
          <button type="button" data-delete="${escapeHTML(game.id)}">Löschen</button>
        </div>
      </div>
    `).join("");
  }

  function editGame(id) {
    const game = games.find(item => item.id === id);
    if (!game) return;

    editingGameId = id;

    $("gameTitle").value = game.title || "";
    $("gameDescription").value = game.description || "";
    $("gameUrl").value = game.url || "";
    $("gameCategory").value = game.category || "Sonstiges";

    if ($("gameId")) $("gameId").value = id;
    if ($("gameFormTitle")) $("gameFormTitle").textContent = "Spiel bearbeiten";
    if ($("saveGameButton")) $("saveGameButton").textContent = "Änderungen speichern";

    showMessage($("gameMessage"), "Bearbeitungsmodus aktiv.", true);

    $("gameForm")?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  async function deleteGame(id) {
    if (!isAdmin) return;

    const game = games.find(item => item.id === id);
    if (!game) return;

    if (!confirm(`Möchtest du „${game.title}“ wirklich löschen?`)) {
      return;
    }

    const { error } = await db
      .from("games")
      .delete()
      .eq("id", id);

    if (error) {
      toast("Löschen fehlgeschlagen: " + error.message);
      return;
    }

    await loadGames();
    await loadAdminStats();
    toast("Spiel gelöscht.");
  }

  $("adminGameList")?.addEventListener("click", event => {
    const editButton = event.target.closest("[data-edit]");
    const deleteButton = event.target.closest("[data-delete]");

    if (editButton) editGame(editButton.dataset.edit);
    if (deleteButton) deleteGame(deleteButton.dataset.delete);
  });

  $("cancelEdit")?.addEventListener("click", () => {
    editingGameId = null;
    $("gameForm")?.reset();

    if ($("gameFormTitle")) $("gameFormTitle").textContent = "Spiel hinzufügen";
    if ($("saveGameButton")) $("saveGameButton").textContent = "Spiel speichern";
    if ($("gameId")) $("gameId").value = "";

    showMessage($("gameMessage"), "");
  });

  // -----------------------------------------------------
  // Klicks auf Spiele und Favoriten
  // -----------------------------------------------------

  $("gameGrid")?.addEventListener("click", event => {
    const favoriteButton = event.target.closest("[data-favorite]");
    if (favoriteButton) {
      event.preventDefault();
      event.stopPropagation();
      toggleFavorite(favoriteButton.dataset.favorite);
      return;
    }

    const playLink = event.target.closest("[data-play]");
    if (playLink) {
      recordGameView(playLink.dataset.play);
    }
  });

  // -----------------------------------------------------
  // Suche und Filter
  // -----------------------------------------------------

  $("searchInput")?.addEventListener("input", renderGames);
  $("categoryFilter")?.addEventListener("change", renderGames);
  $("favoritesOnly")?.addEventListener("change", renderGames);

  // -----------------------------------------------------
  // Initialisierung
  // -----------------------------------------------------

  async function init() {
    await loadGames();
    await updateAuthState();
  }

  init();

})();
