/**
 * Community showcase (moved from the old homepage). Only built when SHOWCASE_ENABLED=true;
 * the matching /api/showcase routes return 404 unless the API also has SHOWCASE_ENABLED=true.
 */
import { initStudioShell, hydrateIcons } from '@dangling-dice/shared';

hydrateIcons();
initStudioShell();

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
    closeDialog(top.id);
  }
});

// Clicking the scrim (outside the dialog box) closes it
document.addEventListener("click", (e) => {
  const top = openDialogs[openDialogs.length - 1];
  if (top && e.target === document.getElementById(top.id)) closeDialog(top.id);
});

// Toasts (shared .toast-stack); messages are always plain text
window.showToast = function (message, type = "info") {
  const container = document.getElementById("toastContainer");
  if (!container) return;
  const toast = document.createElement("div");
  toast.className = `toast${type === "success" ? " toast-success" : type === "error" ? " toast-error" : ""}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("is-leaving");
    setTimeout(() => toast.remove(), 300);
  }, 3200);
};

// ============================================================================
// Multi-Category Indie Developer & Creator Showcase
// ============================================================================
const tagListHtml = (items = []) => items.map((tech) => `<li class="tag">${escapeHtml(tech)}</li>`).join("");

function setLink(el, url) {
  if (!el) return;
  const href = safeUrl(url, { allowRelative: false });
  if (href) {
    el.href = href;
    el.style.display = "";
  } else {
    el.style.display = "none";
  }
}

function populateSpotlight(ids, app, defaultCategory) {
  if (!app) return;
  const el = (key) => document.getElementById(ids[key]);
  el("title")?.closest(".spotlight")?.removeAttribute("hidden");
  if (el("title")) el("title").textContent = app.title;
  if (el("tagline")) el("tagline").textContent = app.tagline;
  if (el("desc")) el("desc").textContent = app.description;
  if (el("author")) el("author").textContent = app.authorSocial ? `${app.authorName} (${app.authorSocial})` : app.authorName;
  setLink(el("live"), app.appUrl);
  setLink(el("github"), app.githubUrl);
  if (el("category")) el("category").textContent = app.category || defaultCategory;
  if (el("stack") && Array.isArray(app.techStack)) el("stack").innerHTML = tagListHtml(app.techStack);
}

const spotlightIds = (prefix) => ({
  title: `${prefix}SpotlightTitle`,
  tagline: `${prefix}SpotlightTagline`,
  desc: `${prefix}SpotlightDesc`,
  author: `${prefix}SpotlightAuthor`,
  live: `${prefix}SpotlightLive`,
  github: `${prefix}SpotlightGithub`,
  category: `${prefix}SpotlightCatBadge`,
  stack: `${prefix}SpotlightStack`,
});

async function fetchDevShowcase() {
  try {
    const res = await fetch(`${API_BASE}/showcase`);
    if (!res.ok) return;
    const json = await res.json();
    const data = json.data || {};

    // 1. Category spotlights across all suites
    const spotlights = data.spotlights || {};
    populateSpotlight(spotlightIds("creator"), spotlights.creator, "Social & Video");
    populateSpotlight(spotlightIds("music"), spotlights.music, "Audio & Music");
    populateSpotlight(spotlightIds("developer"), spotlights.developer, "Developer Tools");

    // 2. App of the week
    const aotw = data.appOfTheWeek || spotlights.developer || spotlights.music || spotlights.creator;
    populateSpotlight(
      {
        title: "aotwTitle",
        tagline: "aotwTagline",
        desc: "aotwDescription",
        author: "aotwAuthor",
        live: "aotwLiveLink",
        github: "aotwGithubLink",
        category: "aotwCategory",
        stack: "aotwTechStack",
      },
      aotw,
      "Developer Tool",
    );

    // 3. Showcase grid
    const gridEl = document.getElementById("devShowcaseGrid");
    if (!gridEl) return;

    if (!data.projects || data.projects.length === 0) {
      gridEl.innerHTML = `
        <div class="card empty-state">
          <p class="small muted">Be the first indie creator featured: use <strong class="ink">Submit your app</strong> above.</p>
        </div>
      `;
      return;
    }

    gridEl.innerHTML = data.projects
      .map((proj) => {
        const appUrl = safeUrl(proj.appUrl, { allowRelative: false });
        const description = String(proj.description || "");
        return `
          <article class="card tool-card${proj.isAppOfTheWeek ? " is-inhouse" : ""}">
            <p class="eyebrow mono">${proj.isAppOfTheWeek ? "Active spotlight" : escapeHtml(proj.category)}</p>
            <h3 class="tool-title">${escapeHtml(proj.title)}</h3>
            <p class="tool-tagline">${escapeHtml(proj.tagline)}</p>
            <p class="muted small">${escapeHtml(description.slice(0, 140))}${description.length > 140 ? "..." : ""}</p>
            <ul class="tag-list" aria-label="Tech stack">${tagListHtml((proj.techStack || []).slice(0, 3))}</ul>
            <div class="tool-foot">
              <span class="small muted">by <strong class="ink">${escapeHtml(proj.authorName)}</strong></span>
              ${appUrl ? `<a href="${escapeHtml(appUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm push-right">Try app<span class="sr-only"> ${escapeHtml(proj.title)} (opens in a new tab)</span></a>` : ""}
            </div>
          </article>
        `;
      })
      .join("");
  } catch (err) {
    console.error("Failed to load developer showcase:", err);
  }
}

// Submission dialog
function openDevSubmissionModal(defaultCategory) {
  openDialog("devSubmissionModal", "#subAppTitle");
  if (defaultCategory) {
    const selectEl = document.getElementById("subCategory");
    if (selectEl) {
      for (let i = 0; i < selectEl.options.length; i++) {
        if (
          selectEl.options[i].value.toLowerCase().includes(defaultCategory.toLowerCase()) ||
          defaultCategory.toLowerCase().includes(selectEl.options[i].value.toLowerCase())
        ) {
          selectEl.selectedIndex = i;
          break;
        }
      }
    }
  }
}

function closeDevSubmissionModal() {
  closeDialog("devSubmissionModal");
}

async function handleDevSubmission(e) {
  e.preventDefault();
  const alertEl = document.getElementById("submissionAlert");
  const submitBtn = document.getElementById("subSubmitBtn");
  const value = (id) => document.getElementById(id)?.value;

  try {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Submitting...";
    }

    const res = await fetch(`${API_BASE}/showcase/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: value("subAppTitle"),
        category: value("subCategory"),
        tagline: value("subTagline"),
        description: value("subDescription"),
        appUrl: value("subAppUrl"),
        githubUrl: value("subGithubUrl"),
        authorName: value("subAuthorName"),
        authorSocial: value("subAuthorSocial"),
        techStack: value("subTechStack"),
        "cf-turnstile-response": document.querySelector('#devSubmissionForm [name="cf-turnstile-response"]')?.value || '',
      }),
    });

    const json = await res.json();
    if (!res.ok) throw new Error(json.message || "Failed to submit project.");

    if (alertEl) {
      alertEl.className = "callout is-ok";
      alertEl.textContent = "Project submitted. Our team will review it for the spotlight.";
      alertEl.style.display = "block";
    }

    document.getElementById("devSubmissionForm")?.reset();
    setTimeout(() => {
      closeDevSubmissionModal();
      if (alertEl) alertEl.style.display = "none";
    }, 2500);
  } catch (err) {
    if (alertEl) {
      alertEl.className = "callout is-error";
      alertEl.textContent = err.message;
      alertEl.style.display = "block";
    }
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Submit for review";
    }
  }
}

window.openDevSubmissionModal = openDevSubmissionModal;
window.closeDevSubmissionModal = closeDevSubmissionModal;
window.handleDevSubmission = handleDevSubmission;

fetchDevShowcase();
