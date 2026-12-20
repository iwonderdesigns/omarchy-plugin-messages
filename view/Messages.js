.pragma library

// Pure functions: which app a notification or window belongs to, and what is
// still waiting. Everything read from the notification files is untrusted.

// hosts: sites a browser notification names (sub-domains match too).
// names: app names, or desktop entry names, a native client sends.
// windows: window classes. title: the app's name in a browser tab's title.
// desktop, url: how to open the app when it has no window.
var CATALOG = [
  { id: "teams", name: "Microsoft Teams", glyph: "󰊻",
    hosts: ["teams.cloud.microsoft", "teams.microsoft.com", "teams.live.com"],
    names: ["microsoft teams", "teams-for-linux"],
    windows: /^(chrome-ompifgpmddkgmclendfeacglnodjjndh-|teams-for-linux$)/i, title: /\bMicrosoft Teams\b/i,
    desktop: ["chrome-ompifgpmddkgmclendfeacglnodjjndh-Default", "teams-for-linux"], url: "https://teams.cloud.microsoft/" },
  { id: "thunderbird", name: "Thunderbird", glyph: "󰇮",
    hosts: [], names: ["thunderbird"],
    windows: /^(org\.mozilla\.)?thunderbird/i, title: null,
    desktop: ["org.mozilla.Thunderbird", "thunderbird"], url: "" },
  { id: "omamail", name: "Omamail", glyph: "󰚇",
    hosts: [], names: ["omamail", "dev.huacnlee.omamail"],
    windows: /^dev\.huacnlee\.omamail$/i, title: null,
    desktop: ["dev.huacnlee.omamail"], url: "" },
  { id: "slack", name: "Slack", glyph: "󰒱",
    hosts: ["slack.com"], names: ["slack"],
    windows: /^(com\.slack\.)?slack$/i, title: /\bSlack\b/,
    desktop: ["slack", "com.slack.Slack"], url: "https://app.slack.com/" },
  { id: "discord", name: "Discord", glyph: "󰙯",
    hosts: ["discord.com"], names: ["discord", "vesktop"],
    windows: /^(com\.discordapp\.)?(discord|vesktop)$/i, title: /\bDiscord\b/,
    desktop: ["Discord", "discord", "vesktop"], url: "https://discord.com/channels/@me" },
  { id: "whatsapp", name: "WhatsApp", glyph: "󰖣",
    hosts: ["web.whatsapp.com"], names: ["whatsapp"],
    windows: /^whatsapp/i, title: /\bWhatsApp\b/,
    desktop: ["WhatsApp"], url: "https://web.whatsapp.com/" },
  { id: "signal", name: "Signal", glyph: "󰿌",
    hosts: [], names: ["signal"],
    windows: /^(org\.signal\.)?signal(-desktop)?$/i, title: null,
    desktop: ["signal-desktop", "signal", "org.signal.Signal"], url: "" },
  { id: "telegram", name: "Telegram", glyph: "󰒊",
    hosts: ["web.telegram.org"], names: ["telegram", "telegram desktop"],
    windows: /^(org\.telegram\.desktop|telegram(-?desktop)?)$/i, title: /\bTelegram\b/,
    desktop: ["org.telegram.desktop"], url: "https://web.telegram.org/" },
  { id: "google-messages", name: "Google Messages", glyph: "󰣓",
    hosts: ["messages.google.com"], names: [],
    windows: null, title: /\bGoogle Messages\b/,
    desktop: ["Google Messages"], url: "https://messages.google.com/web/conversations" },
  { id: "hey", name: "HEY", glyph: "󱠡",
    hosts: ["app.hey.com"], names: ["hey"],
    windows: null, title: /\bHEY\b/,
    desktop: ["HEY"], url: "https://app.hey.com/" },
  { id: "zoom", name: "Zoom", glyph: "󰕧",
    hosts: ["app.zoom.us"], names: ["zoom", "zoom workplace"],
    windows: /^zoom/i, title: null,
    desktop: ["Zoom"], url: "https://app.zoom.us/" }
]

var BROWSER = /^(google-chrome|chrome|chromium|firefox|org\.mozilla\.firefox|zen|brave|microsoft-edge|vivaldi|helium)/i
var MAX_FILE = 4 * 1024 * 1024
var MAX_ROWS = 200
var MAX_ITEMS = 100

// Catalog entries for the ids picked in settings, in catalog order.
function pick(ids) {
  var wanted = []
  for (var i = 0; ids && i < ids.length; i++) wanted.push(String(ids[i]))
  return CATALOG.filter(function(app) { return wanted.indexOf(app.id) >= 0 })
    .concat(wanted.filter(isOther).slice(0, MAX_OTHERS).map(other))
}

// An app outside the catalog, picked because it has sent notifications. Its id
// is OTHER and the site or app name they came from.
var OTHER = "other:"
var MAX_OTHERS = 20

function isOther(id) { return id.indexOf(OTHER) === 0 && id.length > OTHER.length }

function other(id) {
  var name = plain(id.slice(OTHER.length), 64), lower = name.toLowerCase()
  var site = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(lower)
  var escaped = lower.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").replace(/-/g, "[-. ]?")
  return { id: id, name: name, glyph: "󰂚", hosts: site ? [lower] : [], names: [lower],
    windows: !site && escaped.length >= 3 ? new RegExp("(^|\\.)" + escaped + "$", "i") : null, title: null,
    desktop: site ? [] : [name, lower], url: site ? "https://" + lower + "/" : "" }
}

// Apps outside the catalog to offer in settings: those in the notification
// files, and those already picked. Omarchy's own notices are not messages.
function others(live, history, ids) {
  var found = {}, rows = live.concat(history)
  function add(value) {
    var name = plain(value, 64), key = OTHER + name.toLowerCase()
    if (name && !found[key]) found[key] = other(OTHER + name)
  }
  for (var i = 0; ids && i < ids.length; i++) if (isOther(String(ids[i]))) add(String(ids[i]).slice(OTHER.length))
  for (var j = 0; j < rows.length; j++) {
    var row = rows[j]
    if (!row || typeof row !== "object" || appForRow(row, CATALOG)) continue
    var source = String(row.source || row.app || "")
    if (!/^omarchy/i.test(source)) add(source)
  }
  return Object.keys(found).sort().slice(0, MAX_OTHERS).map(function(key) { return found[key] })
}

function hostMatches(host, site) {
  return host === site || host.slice(-site.length - 1) === "." + site
}

function appForRow(row, apps) {
  var source = String(row.source || "").toLowerCase()
  var name = String(row.app || "").toLowerCase()
  var entry = String(row.appIcon || "").toLowerCase()
  for (var i = 0; i < apps.length; i++) {
    if (apps[i].hosts.some(function(site) { return hostMatches(source, site) })) return apps[i]
    if (apps[i].names.indexOf(source) >= 0 || apps[i].names.indexOf(name) >= 0
        || apps[i].names.indexOf(entry) >= 0) return apps[i]
  }
  return null
}

// The app a window shows: its own window, a web app's (chrome-<host>__...),
// or a browser whose current tab is titled with the app's name.
function appForWindow(wmClass, title, apps) {
  var cls = String(wmClass || ""), lower = cls.toLowerCase()
  var web = /^(?:chrome|chromium|brave|msedge|vivaldi|helium)-(.+?)__/.exec(lower)
  for (var i = 0; i < apps.length; i++) {
    if (apps[i].windows && apps[i].windows.test(cls)) return apps[i]
    if (web && apps[i].hosts.some(function(site) { return hostMatches(web[1], site) })) return apps[i]
  }
  if (web || !BROWSER.test(cls)) return null
  for (var j = 0; j < apps.length; j++)
    if (apps[j].title && apps[j].title.test(String(title || ""))) return apps[j]
  return null
}

// One plain line. It is drawn as PlainText as well, so this is for looks.
function plain(value, limit) {
  return String(value || "").slice(0, 4096)
    .replace(/<[^>]*>/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"")
    .replace(/&(apos|#39);/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\s]+/g, " ")
    .trim().slice(0, limit)
}

function parseRows(text) {
  var raw = String(text || "")
  if (!raw.trim() || raw.length > MAX_FILE) return []
  try {
    var value = JSON.parse(raw)
    return Array.isArray(value) ? value.slice(0, MAX_ROWS) : []
  } catch (e) { return [] }
}

function parseState(text) {
  try {
    var value = JSON.parse(String(text || ""))
    if (!value || typeof value.baseline !== "number" || !isFinite(value.baseline)) return null
    var seen = {}
    for (var i = 0; i < CATALOG.length; i++) {
      var at = value.seen ? value.seen[CATALOG[i].id] : 0
      if (typeof at === "number" && isFinite(at)) seen[CATALOG[i].id] = at
    }
    for (var k in value.seen)
      if (isOther(k) && typeof value.seen[k] === "number" && isFinite(value.seen[k])) seen[k] = value.seen[k]
    return { baseline: value.baseline, seen: seen }
  } catch (e) { return null }
}

function marked(state, ids, now) {
  var seen = {}
  for (var k in state.seen) seen[k] = state.seen[k]
  for (var i = 0; i < ids.length; i++) seen[ids[i]] = now
  return { baseline: state.baseline, seen: seen }
}

// What is waiting, grouped by app: [{ id, name, glyph, count, items }].
// On-screen rows come first, so a row in both files counts once.
function groups(live, history, state, apps, countDismissed, now) {
  if (!state) return []
  var rows = live.concat(history), keys = Object.create(null), byApp = {}
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i]
    if (!row || typeof row !== "object" || typeof row.key !== "string" || keys[row.key]) continue
    keys[row.key] = true
    if (typeof row.ts !== "number" || !isFinite(row.ts) || row.ts > now + 60) continue
    if (row.closed_reason === "activated") continue
    if (row.closed_reason === "dismissed" && !countDismissed) continue
    var app = appForRow(row, apps)
    if (!app || row.ts <= Math.max(state.baseline, state.seen[app.id] || 0)) continue
    if (!byApp[app.id]) byApp[app.id] = []
    byApp[app.id].push({ summary: plain(row.summary, 160), body: plain(row.body, 200), ts: row.ts })
  }
  var out = []
  for (var a = 0; a < apps.length; a++) {
    var items = byApp[apps[a].id]
    if (!items) continue
    items.sort(function(x, y) { return y.ts - x.ts })
    out.push({ id: apps[a].id, name: apps[a].name, glyph: apps[a].glyph, count: items.length, items: items.slice(0, MAX_ITEMS) })
  }
  return out
}
