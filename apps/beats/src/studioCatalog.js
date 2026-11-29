/**
 * Studio catalog (moved from the homepage): every studio release, app and tool from /api/items,
 * with search, category filters, sorting and a privacy-enhanced YouTube player dialog.
 * Without JavaScript the section shows a <noscript> fallback instead.
 */
import { icon } from '@dangling-dice/shared';

const API_BASE =
  (window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1") &&
  window.location.port !== "5000" &&
  window.location.port !== "3000"
    ? "http://localhost:5000/api"
    : window.location.origin + "/api";

function escapeHtml(str) {
  if (str === null || str === undefined || str === "") return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Only http(s) URLs (or same-site paths/anchors when allowed) may become hrefs or srcs
// Google Play links from the catalog get campaign tags so Play Console can attribute installs
function withPlayUtm(url, campaign) {
  try {
    const u = new URL(url);
    if (u.hostname !== "play.google.com") return url;
    if (!u.searchParams.has("utm_source")) u.searchParams.set("utm_source", "website");
    if (!u.searchParams.has("utm_campaign")) u.searchParams.set("utm_campaign", campaign);
    return u.href;
  } catch (e) {
    return url;
  }
}

function safeUrl(raw, { allowRelative = true } = {}) {
  const value = String(raw || "").trim();
  if (!value) return "";
  if (allowRelative && (value.startsWith("#") || (value.startsWith("/") && !value.startsWith("//")))) return value;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
  } catch (e) {
    return "";
  }
}

// YouTube Embed Helper with Privacy-Enhanced Mode (youtube-nocookie.com)
function getYouTubeEmbedUrl(url) {
  if (!url) return null;
  try {
    const vMatch = url.match(/[?&]v=([a-zA-Z0-9_-]+)/);
    const playlistMatch = url.match(/[?&]list=([a-zA-Z0-9_-]+)/);

    // Privacy-Enhanced Mode (youtube-nocookie.com prevents tracking cookies until user plays):
    if (vMatch && playlistMatch) {
      return `https://www.youtube-nocookie.com/embed/${vMatch[1]}?list=${playlistMatch[1]}&autoplay=1`;
    }
    if (playlistMatch) {
      return `https://www.youtube-nocookie.com/embed/videoseries?list=${playlistMatch[1]}&autoplay=1`;
    }
    const shortMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]+)/);
    if (shortMatch) {
      return `https://www.youtube-nocookie.com/embed/${shortMatch[1]}?autoplay=1`;
    }
    if (vMatch) {
      return `https://www.youtube-nocookie.com/embed/${vMatch[1]}?autoplay=1`;
    }
    if (url.includes("youtube.com/embed/") || url.includes("youtube-nocookie.com/embed/")) {
      const sanitized = url.replace("www.youtube.com/embed/", "www.youtube-nocookie.com/embed/");
      return sanitized.includes('autoplay=1') ? sanitized : (sanitized.includes('?') ? `${sanitized}&autoplay=1` : `${sanitized}?autoplay=1`);
    }
  } catch (e) {
    return null;
  }
  return null;
}

// Dialogs: open/close with focus management; Escape closes the topmost one
const openDialogs = [];

function openDialog(id, focusSelector) {
  const overlay = document.getElementById(id);
  if (!overlay) return;
  if (overlay.style.display !== "flex") {
    openDialogs.push({ id, returnTo: document.activeElement });
  }
  overlay.style.display = "flex";
  const target = (focusSelector && overlay.querySelector(focusSelector)) || overlay.querySelector('button, [href], input, select, textarea');
  target?.focus();
}

function closeDialog(id) {
  const overlay = document.getElementById(id);
  if (!overlay || overlay.style.display === "none") return;
  overlay.style.display = "none";
  const idx = openDialogs.map((d) => d.id).lastIndexOf(id);
  if (idx !== -1) {
    const [entry] = openDialogs.splice(idx, 1);
    if (entry.returnTo && document.contains(entry.returnTo)) entry.returnTo.focus();
  }
}

window.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const top = openDialogs[openDialogs.length - 1];
  if (top) {
    if (top.id === "cinemaModal") closeCinemaModal();
    else closeDialog(top.id);
  }
});

// Clicking the scrim (outside the dialog box) closes it
document.addEventListener("click", (e) => {
  const top = openDialogs[openDialogs.length - 1];
  if (top && e.target === document.getElementById(top.id)) {
    if (top.id === "cinemaModal") closeCinemaModal();
    else closeDialog(top.id);
  }
});

// Cinema Modal Controls
function openCinemaModal(title, urlOrEmbed) {
  const titleEl = document.getElementById("cinemaTitle");
  const iframeEl = document.getElementById("cinemaIframe");

  // Guarantee valid embed format in Privacy-Enhanced mode
  const embedUrl = (urlOrEmbed && (urlOrEmbed.includes("youtube.com/embed/") || urlOrEmbed.includes("youtube-nocookie.com/embed/")))
    ? urlOrEmbed.replace("www.youtube.com/embed/", "www.youtube-nocookie.com/embed/")
    : (getYouTubeEmbedUrl(urlOrEmbed) || urlOrEmbed);

  if (titleEl) titleEl.textContent = title;
  if (iframeEl) iframeEl.src = safeUrl(embedUrl, { allowRelative: false });
  openDialog("cinemaModal");
}

function closeCinemaModal() {
  const iframeEl = document.getElementById("cinemaIframe");
  if (iframeEl) iframeEl.src = "";
  closeDialog("cinemaModal");
}

// Expose modal functions to window for inline HTML onclick handlers
window.openCinemaModal = openCinemaModal;
window.closeCinemaModal = closeCinemaModal;

function logMessage(msg, type = "info") {
  if (type === "error") console.error(`[DanglingDice] ${msg}`);
}

let allResources = [];
let renderedResources = [];
let selectedCategory = "All";
let searchQuery = "";
let sortOption = "newest";
let isCatalogExpanded = false;
const RECENT_ROW_LIMIT = 6;

// Category Filtering
window.filterCategory = function (cat) {
  selectedCategory = cat;
  isCatalogExpanded = false;
  document.querySelectorAll(".pill-btn").forEach((btn) => {
    const active = btn.dataset.cat === cat;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  renderCatalog();
};

window.handleSearch = function (q) {
  searchQuery = (q || "").trim().toLowerCase();
  isCatalogExpanded = false;
  const clearBtn = document.getElementById("searchClearBtn");
  if (clearBtn) clearBtn.style.display = searchQuery ? "inline-flex" : "none";
  renderCatalog();
};

window.clearSearch = function () {
  const input = document.getElementById("catalogSearchInput");
  if (input) {
    input.value = "";
    input.focus();
  }
  searchQuery = "";
  isCatalogExpanded = false;
  const clearBtn = document.getElementById("searchClearBtn");
  if (clearBtn) clearBtn.style.display = "none";
  renderCatalog();
};

window.handleSort = function (opt) {
  sortOption = opt;
  renderCatalog();
};

window.toggleCatalogExpand = function () {
  isCatalogExpanded = !isCatalogExpanded;
  renderCatalog();
};

// Resources Fetch
async function fetchResources() {
  const grid = document.getElementById("resourcesGrid");
  try {
    logMessage(`GET /api/items...`);
    const res = await fetch(`${API_BASE}/items`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message);

    allResources = json.data || [];
    logMessage(`Loaded ${allResources.length} items from database.`, "success");
    renderCatalog();
  } catch (err) {
    if (grid)
      grid.innerHTML = `<div class="card empty-state"><p class="small">The catalog is temporarily unavailable. Please try again shortly.</p></div>`;
    logMessage(`Fetch error: ${err.message}`, "error");
  }
}

function openCatalogItem(item) {
  if (!item) return;
  const ytEmbed = getYouTubeEmbedUrl(item.mediaUrl);
  const targetUrl = withPlayUtm(safeUrl(item.liveUrl || item.mediaUrl || "#catalog") || "#catalog", "beats_catalog");
  if (ytEmbed) {
    openCinemaModal(item.title || "Studio release", ytEmbed);
  } else if (targetUrl.startsWith("#")) {
    document.querySelector(targetUrl)?.scrollIntoView({ behavior: "smooth" });
  } else {
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  }
}

// Render Filtered and Sorted Catalog
function renderCatalog() {
  const grid = document.getElementById("resourcesGrid");
  const countBadge = document.getElementById("countBadge");
  const expandWrapper = document.getElementById("catalogExpandWrapper");
  const toggleBtn = document.getElementById("toggleCatalogBtn");
  if (!grid) return;

  // 1. Filter to strictly Dangling Dice Studios™ In-House Releases (exclude partner/affiliate items & dead legacy placeholders)
  const studioOnlyResources = allResources.filter((item) => {
    if (item.isAffiliate) return false;
    const url = (item.liveUrl || item.mediaUrl || "").toLowerCase();
    if (url.includes("vpn.danglingdice.com") || url === "#mongoinspector") return false;
    // Temporarily hide Coding Tutorials until dedicated Dangling Dice Coding YouTube is connected
    if (item.category === "Coding Tutorials") return false;
    return true;
  });

  // 2. Filter by Category & Search Query
  const filtered = studioOnlyResources.filter((item) => {
    const matchesCategory = selectedCategory === "All" || item.category === selectedCategory;
    if (!matchesCategory) return false;
    if (!searchQuery) return true;

    const titleMatch = (item.title || "").toLowerCase().includes(searchQuery);
    const descMatch = (item.description || "").toLowerCase().includes(searchQuery);
    const catMatch = (item.category || "").toLowerCase().includes(searchQuery);
    const cleanQuery = searchQuery.replace(/^#/, "");
    const tagsMatch = (item.tags || []).some((t) => t.toLowerCase().includes(cleanQuery));

    return titleMatch || descMatch || catMatch || tagsMatch;
  });

  // 3. Sort
  if (sortOption === "alpha") {
    filtered.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
  } else if (sortOption === "price-low") {
    filtered.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
  } else if (sortOption === "price-high") {
    filtered.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
  } else {
    filtered.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }

  // 4. Count Badge
  if (countBadge) {
    if (searchQuery || selectedCategory !== "All") {
      countBadge.textContent = `${filtered.length} of ${studioOnlyResources.length} releases`;
    } else {
      countBadge.textContent = `${filtered.length} studio ${filtered.length === 1 ? "release" : "releases"}`;
    }
  }

  // 5. Empty State
  if (filtered.length === 0) {
    if (expandWrapper) expandWrapper.style.display = "none";
    const filterNotice = searchQuery
      ? `No items match "<strong class="ink">${escapeHtml(searchQuery)}</strong>"${selectedCategory !== "All" ? ` in ${escapeHtml(selectedCategory)}` : ""}.`
      : `No items found in <strong class="ink">${escapeHtml(selectedCategory)}</strong>.`;

    grid.innerHTML = `
      <div class="card empty-state">
        <h3 class="tool-title">No matching releases</h3>
        <p class="muted small">${filterNotice}</p>
        <button type="button" class="btn btn-sm" onclick="clearSearch(); filterCategory('All');">Reset all filters</button>
      </div>
    `;
    renderedResources = [];
    return;
  }

  // 6. Expand Button Visibility & Label
  const totalMatches = filtered.length;
  if (expandWrapper && toggleBtn) {
    if (totalMatches > RECENT_ROW_LIMIT) {
      expandWrapper.style.display = "flex";
      toggleBtn.innerHTML = isCatalogExpanded
        ? `Show recent uploads only${icon("chevron-down", { className: "is-flipped" })}`
        : `View the entire catalog (${totalMatches} items)${icon("chevron-down")}`;
      toggleBtn.setAttribute("aria-expanded", String(isCatalogExpanded));
    } else {
      expandWrapper.style.display = "none";
    }
  }

  // 7. Slice to Recent Row unless Expanded
  renderedResources = isCatalogExpanded ? filtered : filtered.slice(0, RECENT_ROW_LIMIT);

  // 8. Cards: the title button opens the item (stretched over the card); data attributes, never inline JS
  grid.innerHTML = renderedResources
    .map((item, index) => {
      const thumb = safeUrl(item.imageUrl) || "/images/banner.jpg";
      const ytEmbed = getYouTubeEmbedUrl(item.mediaUrl);
      const targetUrl = withPlayUtm(safeUrl(item.liveUrl || item.mediaUrl || "#catalog") || "#catalog", "beats_catalog");
      const isInternalAnchor = targetUrl.startsWith("#");
      const mediaUrl = withPlayUtm(safeUrl(item.mediaUrl, { allowRelative: false }), "beats_catalog");

      let actionButton = "";
      if (item.isTool) {
        const isGithub = targetUrl.includes("github.com");
        const label = isInternalAnchor ? "Explore sandboxes" : isGithub ? "View on GitHub" : "Launch web app";
        actionButton = `<a href="${escapeHtml(targetUrl)}" ${isInternalAnchor ? "" : 'target="_blank" rel="noopener noreferrer"'} class="btn ${isGithub ? "" : "btn-primary"} btn-sm">${label}${isInternalAnchor ? "" : '<span class="sr-only"> (opens in a new tab)</span>'}</a>`;
      } else if (ytEmbed) {
        actionButton = `<button type="button" class="btn btn-sm" data-action="open" data-index="${index}">${icon("play")}Stream on site</button>`;
      } else if (mediaUrl && mediaUrl.includes("play.google.com")) {
        actionButton = `<a href="${escapeHtml(mediaUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm">Google Play<span class="sr-only"> (opens in a new tab)</span></a>`;
      } else if (mediaUrl) {
        actionButton = `<a href="${escapeHtml(mediaUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm">Open channel<span class="sr-only"> (opens in a new tab)</span></a>`;
      }

      return `
      <article class="card resource-card">
        <div class="resource-thumb">
          <img src="${escapeHtml(thumb)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='/images/banner.jpg'" />
          ${ytEmbed ? `<span class="resource-play">${icon("play")}</span>` : ""}
        </div>
        <div class="resource-body">
          <h3 class="resource-title"><button type="button" class="resource-open" data-action="open" data-index="${index}">${escapeHtml(item.title)}</button></h3>
          <p class="muted small">${escapeHtml(item.description)}</p>
          <div class="resource-foot">
            <span class="tag">${escapeHtml(item.category || "Official release")}</span>
            ${actionButton}
          </div>
        </div>
      </article>
    `;
    })
    .join("");
}

export function initStudioCatalog() {
  fetchResources();
  document.getElementById("resourcesGrid")?.addEventListener("click", (e) => {
  const trigger = e.target.closest('[data-action="open"]');
  if (!trigger) return;
  openCatalogItem(renderedResources[Number(trigger.dataset.index)]);
});
}
