// Run with: node --test
const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")

const M = vm.createContext({})
vm.runInContext(fs.readFileSync(path.join(__dirname, "../view/Messages.js"), "utf8").replace(/^\.pragma.*$/m, ""), M)
const apps = M.pick(["teams", "thunderbird", "slack"])
const state = { baseline: 100, seen: {} }
const teams = (key, ts, extra) => ({ key, ts, app: "Google Chrome", source: "teams.cloud.microsoft", summary: "A", body: "", ...extra })
const counts = (live, history, s = state, dismissed = true) =>
  Object.fromEntries(M.groups(live, history, s, apps, dismissed, 1000).map(g => [g.id, g.count]))

test("counts by site and app name, once per key, and ignores the rest", () => {
  assert.deepEqual(counts([teams("a", 200)], [teams("a", 200), teams("b", 201),
    { key: "c", ts: 202, app: "Thunderbird", source: "Thunderbird" },
    { key: "d", ts: 203, app: "Google Chrome", source: "example.com" },
    { key: "e", ts: 204, app: "Google Chrome", source: "notslack.com" }]), { teams: 2, thunderbird: 1 })
})

test("clicked ones are read; dismissed ones follow the setting", () => {
  const rows = [teams("a", 200, { closed_reason: "activated" }), teams("b", 200, { closed_reason: "dismissed" }), teams("c", 200, { closed_reason: "expired" })]
  assert.deepEqual(counts([], rows), { teams: 2 })
  assert.deepEqual(counts([], rows, state, false), { teams: 1 })
})

test("marking an app read clears only that app, and later ones count again", () => {
  const thunderbird = { key: "t", ts: 300, app: "Thunderbird", source: "Thunderbird" }
  const read = M.marked(state, ["teams"], 400)
  assert.deepEqual(counts([], [teams("a", 300), thunderbird], read), { thunderbird: 1 })
  assert.deepEqual(counts([], [teams("b", 401)], read), { teams: 1 })
  assert.deepEqual(counts([], [teams("a", 50)]), {})
})

test("Omamail, by name or desktop entry, and its window", () => {
  const only = M.pick(["omamail"])
  const rows = [{ key: "a", ts: 200, app: "Omamail", source: "Omamail" }, { key: "b", ts: 201, app: "", appIcon: "dev.huacnlee.omamail" }]
  assert.equal(M.groups([], rows, state, only, true, 1000)[0].count, 2)
  assert.equal(M.appForWindow("dev.huacnlee.omamail", "Inbox", only)?.id, "omamail")
})

test("windows", () => {
  const id = (c, t) => M.appForWindow(c, t, apps)?.id
  assert.equal(id("chrome-ompifgpmddkgmclendfeacglnodjjndh-Default", ""), "teams")
  assert.equal(id("google-chrome", "Chat | Someone | Microsoft Teams - Google Chrome"), "teams")
  assert.equal(id("chrome-app.slack.com__client-Default", ""), "slack")
  assert.equal(id("org.mozilla.Thunderbird", "Inbox"), "thunderbird")
  assert.equal(id("com.microsoft.VSCode", "Microsoft Teams notes"), undefined)
  assert.equal(id("google-chrome", "News - Google Chrome"), undefined)
})

test("hostile or broken input is harmless", () => {
  assert.equal(M.plain('<img src="https://example.invalid/x">Hi &amp; bye\n\u202e', 50), "Hi & bye")
  assert.equal(M.parseRows("{").length, 0)
  assert.equal(M.parseRows('{"a":1}').length, 0)
  assert.equal(M.parseState("null"), null)
  assert.deepEqual(counts([null, 3, {}, { key: "x", ts: "9" }], []), {})
})

test("other apps: found in the files, picked by id, counted and remembered", () => {
  const rows = [{ key: "a", ts: 200, app: "Foo Chat", source: "Foo Chat" }, { key: "b", ts: 201, app: "Google Chrome", source: "chat.example.com" },
    { key: "c", ts: 202, app: "Slack", source: "Slack" }, { key: "d", ts: 203, app: "omarchy-action", source: "omarchy-action" }, { key: "e", ts: 204, app: "", source: "" }, null]
  const ids = Array.from(M.others([], rows, ["other:Gone"]), a => a.id)
  assert.deepEqual(ids, ["other:chat.example.com", "other:Foo Chat", "other:Gone"])
  const picked = M.pick(["other:foo chat", "other:chat.example.com", "nonsense"])
  assert.equal(picked.length, 2)
  assert.deepEqual(Object.fromEntries(M.groups([], rows, state, picked, true, 1000).map(g => [g.id, g.count])), { "other:foo chat": 1, "other:chat.example.com": 1 })
  assert.equal(M.parseState(JSON.stringify(M.marked(state, ["other:Foo Chat"], 500))).seen["other:Foo Chat"], 500)
  assert.equal(M.pick(["other:evil.example/x y"])[0].url, "")
})

test("lists every waiting message up to 100, newest first", () => {
  const rows = Array.from({ length: 130 }, (_, i) => teams("k" + i, 200 + i))
  const [group] = M.groups([], rows, state, apps, true, 1000)
  assert.equal(group.count, 130)
  assert.equal(group.items.length, 100)
  assert.equal(group.items[0].ts, 329)
})
