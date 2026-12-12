const SPREADSHEET_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQQQwcE84wyqgyut6pu0pfKXDdQ5L4UC9lKKBoxBHi_N0gSuJd7JpGTx6uR3GGVB9SSPauMTrv0McIK/pub?gid=292424894&single=true&output=csv";
const PAGE = 18;
const state = { news: [], curated: [], topic: "Todas", query: "", shown: PAGE };
const $ = id => document.getElementById(id);

const esc = s => (s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = u => { try { const p = new URL(u); return /^https?:$/.test(p.protocol) ? p.href : "#"; } catch { return "#"; } };
const host = u => { try { return new URL(u).hostname.replace("www.", ""); } catch { return u; } };

function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  if (m < 1440) return `há ${Math.round(m / 60)} h`;
  return `há ${Math.round(m / 1440)} d`;
}

const match = (text) => !state.query || text.toLowerCase().includes(state.query);

function card({ title, link, tag, left, right, image }) {
  return `<article class="card">
    <div class="img">${image ? `<img src="${esc(safeUrl(image))}" alt="" loading="lazy" onerror="this.remove()">` : '<i class="far fa-newspaper"></i>'}</div>
    <div class="body">
      ${tag ? `<span class="tag">${esc(tag)}</span>` : ""}
      <h3><a href="${esc(safeUrl(link))}" target="_blank" rel="noopener">${esc(title)}</a></h3>
      <div class="meta"><span>${esc(left)}</span><span>${esc(right)}</span></div>
    </div></article>`;
}

function renderChips(topics) {
  $("chips").innerHTML = ["Todas", ...topics].map(t =>
    `<button class="chip ${t === state.topic ? "active" : ""}" data-t="${esc(t)}">${esc(t)}</button>`).join("");
}

function renderNews() {
  const list = state.news.filter(n =>
    (state.topic === "Todas" || n.topic === state.topic) && match(`${n.title} ${n.source}`));
  $("news").innerHTML = list.length
    ? list.slice(0, state.shown).map(n => card({ title: n.title, link: n.link, tag: n.topic, left: n.source, right: ago(n.date) })).join("")
    : '<div class="msg">Nenhuma notícia encontrada.</div>';
  $("more").hidden = list.length <= state.shown;
}

function renderCurated() {
  const list = state.curated.filter(r => match(`${r.title} ${r.link}`));
  $("curated").innerHTML = list.length
    ? list.map(r => card({ title: r.title, link: r.link, left: host(r.link), right: "", image: r.image })).join("")
    : '<div class="msg">Nenhum link curado.</div>';
}

async function loadNews() {
  try {
    const res = await fetch(`news.json?t=${Date.now()}`);
    const data = await res.json();
    state.news = data.items;
    $("updated").textContent = `Atualizado ${ago(data.updated)} · ${data.items.length} notícias`;
    renderChips(data.topics);
    renderNews();
  } catch {
    $("news").innerHTML = '<div class="msg">Não foi possível carregar as notícias.</div>';
    $("updated").textContent = "Falha na atualização";
  }
}

function loadCurated() {
  Papa.parse(`${SPREADSHEET_URL}&t=${Date.now()}`, {
    download: true, header: true, skipEmptyLines: true,
    complete: r => {
      state.curated = r.data.filter(x => x["Título"] && x.Link)
        .map(x => ({ title: x["Título"], link: x.Link, image: x.Imagem }));
      renderCurated();
    },
    error: () => { $("curated").innerHTML = '<div class="msg">Erro ao carregar curadoria.</div>'; }
  });
}

async function refresh() {
  const b = $("refresh");
  b.classList.add("spin");
  await Promise.all([loadNews(), loadCurated()]);
  b.classList.remove("spin");
}

$("chips").addEventListener("click", e => {
  const t = e.target.dataset.t;
  if (!t) return;
  state.topic = t; state.shown = PAGE;
  document.querySelectorAll(".chip").forEach(c => c.classList.toggle("active", c.dataset.t === t));
  renderNews();
});
$("q").addEventListener("input", e => { state.query = e.target.value.trim().toLowerCase(); state.shown = PAGE; renderNews(); renderCurated(); });
$("more").addEventListener("click", () => { state.shown += PAGE; renderNews(); });
$("refresh").addEventListener("click", refresh);
$("theme").addEventListener("click", () => {
  const d = document.documentElement;
  d.dataset.theme = d.dataset.theme === "dark" ? "light" : "dark";
  localStorage.theme = d.dataset.theme;
});

refresh();
setInterval(refresh, 5 * 60 * 1000); // recarrega a cada 5 min
