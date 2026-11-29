/**
 * Developer APIs on RapidAPI: one card per listing with "Test live" (runs against the public /v1
 * gateway) and "View on RapidAPI". The cards and links are static HTML; this script adds the
 * live sandbox drawer (moved from the old homepage).
 */
const SANDBOX_PRESETS = {
  schema: {
    title: "JSON & SQL schema converter",
    endpoint: "/v1/schema/infer",
    payload: {
      rootName: "UserAccount",
      jsonInput: {
        id: "550e8400-e29b-41d4-a716-446655440000",
        email: "creator@dangling-dice-studios.com",
        plan: "PRO",
        credits: 2500,
        active: true,
      },
    },
  },
  geo: {
    title: "Land acreage & GPS calculator",
    endpoint: "/v1/geo/parcel-metrics",
    payload: {
      coordinates: [
        [-86.7816, 36.1627],
        [-86.7796, 36.1627],
        [-86.7796, 36.1642],
        [-86.7816, 36.1642],
      ],
    },
  },
  privacy: {
    title: "Sensitive data & log redactor",
    endpoint: "/v1/privacy/redact",
    payload: {
      mode: "mask",
      text: "Customer email is jacob@dangling-dice-studios.com, phone (615) 555-0199, SSN 123-45-6789.",
    },
  },
  music: {
    title: "Chord progression & MIDI generator",
    endpoint: "/v1/music/progression",
    payload: {
      preset: "lofi_chill",
      key: "Eb",
    },
  },
  finance: {
    title: "Loan payoff & ROI calculator",
    endpoint: "/v1/finance/amortization",
    payload: {
      principal: 250000,
      annualRatePercent: 6.25,
      termMonths: 360,
    },
  },
};

let activeSandboxKey = "schema";
let sandboxOpener = null;

window.openCloudSandbox = async function (key) {
  const preset = SANDBOX_PRESETS[key] || SANDBOX_PRESETS.schema;
  activeSandboxKey = key in SANDBOX_PRESETS ? key : "schema";
  sandboxOpener = document.activeElement;
  const drawer = document.getElementById("cloudSandboxDrawer");
  const titleEl = document.getElementById("sandboxTitle");
  const badgeEl = document.getElementById("sandboxBadge");
  const inputEl = document.getElementById("sandboxInput");

  if (titleEl) titleEl.textContent = preset.title;
  if (badgeEl) badgeEl.textContent = `Live cloud sandbox · POST ${preset.endpoint}`;
  if (inputEl) inputEl.value = JSON.stringify(preset.payload, null, 2);
  if (drawer) {
    drawer.style.display = "grid";
    drawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
    inputEl?.focus({ preventScroll: true });
  }
  await window.runCloudSandbox();
};

window.closeCloudSandbox = function () {
  const drawer = document.getElementById("cloudSandboxDrawer");
  if (drawer) drawer.style.display = "none";
  if (sandboxOpener && document.contains(sandboxOpener)) sandboxOpener.focus();
};

window.runCloudSandbox = async function () {
  const preset = SANDBOX_PRESETS[activeSandboxKey] || SANDBOX_PRESETS.schema;
  const inputEl = document.getElementById("sandboxInput");
  const outputEl = document.getElementById("sandboxOutput");
  const labelEl = document.getElementById("sandboxOutputLabel");

  if (!inputEl || !outputEl) return;
  outputEl.textContent = "Executing on Dangling Dice Cloud Engine...";

  try {
    const parsedBody = JSON.parse(inputEl.value);
    const baseOrigin =
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") &&
      window.location.port !== "5000" &&
      window.location.port !== "3000"
        ? "http://localhost:5000"
        : window.location.origin;

    const res = await fetch(`${baseOrigin}${preset.endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsedBody),
    });
    const json = await res.json();
    if (labelEl) {
      labelEl.textContent = `Live engine output (${json.latencyMs ?? 1}ms · HTTP ${res.status})`;
    }
    if (activeSandboxKey === "finance" && json.data?.schedule) {
      outputEl.textContent = JSON.stringify(
        {
          monthlyPayment: json.data.monthlyPayment,
          totalPrincipal: json.data.totalPrincipal,
          totalInterest: json.data.totalInterest,
          totalCost: json.data.totalCost,
          first3MonthsPreview: json.data.schedule.slice(0, 3),
        },
        null,
        2,
      );
    } else {
      outputEl.textContent = JSON.stringify(json.data || json, null, 2);
    }
  } catch (err) {
    outputEl.textContent = `Error: ${err.message}`;
  }
};

