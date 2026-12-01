(() => {
  const cfg = window.PLAYZONE_CONFIG || {};
  const hasConfig = cfg.supabaseUrl && cfg.supabaseAnonKey &&
    !cfg.supabaseUrl.includes("DEIN-PROJEKT") &&
    !cfg.supabaseAnonKey.includes("DEIN_SUPABASE");
  const $ = (id) => document.getElementById(id);
  const state = { client: null, user: null, games: [], editingImage: null };

  $("year").textContent = new Date().getFullYear();

  function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");
    window.setTimeout(() => el.classList.remove("show"), 2800);
  }
  function showModal() { $("login-modal").classList.remove("hidden"); $("login-error").textContent = ""; }
  function hideModal() { $("login-modal").classList.add("hidden"); }
  function escapeHtml(value = "") {
    return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  function safeHttpUrl(value) {
    try { const u = new URL(value); return ["https:", "http:"].includes(u.protocol) ? u.href : null; }
    catch { return null; }
  }
  function renderGames() {
    $("game-count").textContent = `${state.games.length} SPIEL${state.games.length === 1 ? "" : "E"}`;
    const grid = $("games-grid");
    if (!state.games.length) {
      grid.innerHTML = '<div class="empty-state">Noch keine Spiele eingetragen. Der Administrator kann sie nach dem Login hinzufügen.</div>';
      return;
    }
    grid.innerHTML = state.games.map(g => {
      const url = safeHttpUrl(g.url);
      const thumb = g.thumbnail_url
        ? `<img class="game-thumb" src="${escapeHtml(g.thumbnail_url)}" alt="${escapeHtml(g.title)} – Thumbnail" loading="lazy">`
        : `<div class="thumb-placeholder">${escapeHtml(g.title.slice(0, 2).toUpperCase())}</div>`;
      return `<article class="game-card">${thumb}<div class="game-details"><h3>${escapeHtml(g.title)}</h3><p>${escapeHtml(g.description || "Öffne das Spiel und starte direkt.")}</p>${url ? `<a class="play-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">SPIEL STARTEN <span>↗</span></a>` : ""}</div></article>`;
    }).join("");
  }
  function renderAdminList() {
    $("admin-list").innerHTML = state.games.map(g => {
      const thumb = g.thumbnail_url ? `<img src="${escapeHtml(g.thumbnail_url)}" alt="">` : `<div class="mini-placeholder">${escapeHtml(g.title.slice(0,2).toUpperCase())}</div>`;
      return `<div class="admin-row">${thumb}<div class="admin-row-info"><strong>${escapeHtml(g.title)}</strong><small>${escapeHtml(g.url)}</small></div><div class="row-actions"><button class="small-button" data-edit="${g.id}">Bearbeiten</button><button class="small-button delete" data-delete="${g.id}">Löschen</button></div></div>`;
    }).join("") || '<p class="muted">Noch keine Spiele vorhanden.</p>';
  }
  async function loadGames() {
    if (!state.client) {
      $("game-count").textContent = "EINRICHTUNG ERFORDERLICH";
      $("games-grid").innerHTML = '<div class="empty-state">Bitte zuerst die Supabase-Zugangsdaten in <code>config.js</code> eintragen und die SQL-Einrichtung ausführen.</div>';
      return;
    }
    const { data, error } = await state.client.from("games").select("id,title,description,url,thumbnail_url,created_at").order("created_at", { ascending: false });
    if (error) {
      $("games-grid").innerHTML = '<div class="empty-state">Die Spiele konnten nicht geladen werden. Bitte Supabase-Konfiguration und Datenbankregeln prüfen.</div>';
      console.error(error);
      return;
    }
    state.games = data || [];
    renderGames();
    if (state.user) renderAdminList();
  }
  async function refreshAuth() {
    const { data: { session } } = await state.client.auth.getSession();
    state.user = session?.user || null;
    $("admin-panel").classList.toggle("hidden", !state.user);
    $("admin-open").textContent = state.user ? "Verwaltung öffnen" : "Admin-Login";
    if (state.user) renderAdminList();
  }
  function resetForm() {
    $("game-form").reset();
    $("game-id").value = "";
    $("form-heading").textContent = "Neues Spiel hinzufügen";
    $("cancel-edit").classList.add("hidden");
    state.editingImage = null;
  }
  async function uploadThumbnail(file) {
    if (!file) return state.editingImage;
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) throw new Error("Bitte nur JPG, PNG oder WebP verwenden.");
    if (file.size > 5 * 1024 * 1024) throw new Error("Das Thumbnail darf maximal 5 MB groß sein.");
    const ext = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await state.client.storage.from("game-thumbnails").upload(path, file, { upsert: false, contentType: file.type });
    if (error) throw error;
    const { data } = state.client.storage.from("game-thumbnails").getPublicUrl(path);
    return data.publicUrl;
  }

  $("admin-open").addEventListener("click", async () => {
    if (state.user) {
      $("admin-panel").classList.toggle("hidden");
      if (! $("admin-panel").classList.contains("hidden")) $("admin-panel").scrollIntoView({ behavior: "smooth" });
    } else showModal();
  });
  document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", hideModal));
  $("login-modal").addEventListener("click", e => { if (e.target === $("login-modal")) hideModal(); });

  $("login-form").addEventListener("submit", async e => {
    e.preventDefault();
    if (!state.client) return;
    $("login-error").textContent = "";
    const { error } = await state.client.auth.signInWithPassword({
      email: $("email").value.trim(),
      password: $("password").value
    });
    if (error) { $("login-error").textContent = "Anmeldung fehlgeschlagen. Zugangsdaten prüfen."; return; }
    await refreshAuth();
    hideModal();
    $("admin-panel").classList.remove("hidden");
    $("admin-panel").scrollIntoView({ behavior: "smooth" });
    await loadGames();
  });

  $("logout").addEventListener("click", async () => {
    await state.client.auth.signOut();
    state.user = null;
    $("admin-panel").classList.add("hidden");
    $("admin-open").textContent = "Admin-Login";
    toast("Du wurdest abgemeldet.");
  });

  $("game-form").addEventListener("submit", async e => {
    e.preventDefault();
    if (!state.user) return toast("Bitte zuerst anmelden.");
    const message = $("form-message");
    message.textContent = "Speichere …";
    try {
      const id = $("game-id").value;
      const title = $("game-title").value.trim();
      const description = $("game-description").value.trim();
      const url = safeHttpUrl($("game-url").value.trim());
      if (!url) throw new Error("Bitte eine gültige HTTP- oder HTTPS-Adresse eingeben.");
      const file = $("game-image").files[0];
      const thumbnail_url = await uploadThumbnail(file);
      const payload = { title, description, url, thumbnail_url };
      const result = id
        ? await state.client.from("games").update(payload).eq("id", id)
        : await state.client.from("games").insert(payload);
      if (result.error) throw result.error;
      message.textContent = "Spiel gespeichert.";
      resetForm();
      await loadGames();
      renderAdminList();
      toast("Spiel gespeichert.");
    } catch (err) {
      console.error(err);
      message.textContent = err.message || "Speichern fehlgeschlagen.";
    }
  });

  $("cancel-edit").addEventListener("click", resetForm);
  $("admin-list").addEventListener("click", async e => {
    const editId = e.target.dataset.edit;
    const deleteId = e.target.dataset.delete;
    if (editId) {
      const g = state.games.find(x => x.id === editId);
      if (!g) return;
      $("game-id").value = g.id;
      $("game-title").value = g.title;
      $("game-description").value = g.description || "";
      $("game-url").value = g.url;
      state.editingImage = g.thumbnail_url;
      $("form-heading").textContent = "Spiel bearbeiten";
      $("cancel-edit").classList.remove("hidden");
      $("game-form").scrollIntoView({ behavior: "smooth" });
    }
    if (deleteId) {
      const g = state.games.find(x => x.id === deleteId);
      if (!g || !confirm(`„${g.title}“ wirklich löschen?`)) return;
      const { error } = await state.client.from("games").delete().eq("id", deleteId);
      if (error) { toast("Löschen fehlgeschlagen. Berechtigungen prüfen."); return; }
      await loadGames();
      renderAdminList();
      toast("Spiel gelöscht.");
    }
  });

  async function start() {
    if (!hasConfig || !window.supabase?.createClient) return loadGames();
    state.client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    await refreshAuth();
    await loadGames();
    state.client.auth.onAuthStateChange((_event, session) => {
      state.user = session?.user || null;
      $("admin-panel").classList.toggle("hidden", !state.user);
      $("admin-open").textContent = state.user ? "Verwaltung öffnen" : "Admin-Login";
      if (state.user) loadGames();
    });
  }
  start();
})();
