// Plays every way through the story with real taps and fails on anything wrong: a missing step, a console error, a button off the screen, a page that scrolls by itself.
//   node tools/browser/check.mjs URL [WIDTHxHEIGHT ...] [--only=name,name] [--shots=DIR]
// On the public version (plain files) it plays the visitor's paths, once with the wifi off. On a local server it also plays the paths with a real second phone.
import { chromium } from "playwright-core"; import { mkdirSync } from "fs";
const args = process.argv.slice(2), url = args.find(a => /^http/.test(a))?.replace('//localhost', '//127.0.0.1').replace(/\/$/, ''), opt = n => args.find(a => a.startsWith(`--${n}=`))?.split("=")[1];
const sizes = args.filter(a => /^\d+x\d+$/.test(a)), only = opt("only")?.split(","), shots = opt("shots"); if (!sizes.length) sizes.push("1440x900", "390x844");
if (!/localhost|127\.0\.0\.1/.test(url)) throw new Error("Local copy only.");
const server = await fetch(url + "/api/phones").then(r => r.ok, () => false); console.log(url, server ? "(server version)" : "(public version)");
const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
let bad = 0; const ROOM = server ? "?room=check" + Math.random().toString(36).slice(2, 8) : "";   // a room of its own, so a check never disturbs an open page or another check

async function visitor(size, extra = {}, path = "") {
  const [width, height] = size.split("x").map(Number), small = width < 600, errors = [];
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: small, isMobile: small, ...extra }), p = await ctx.newPage();
  p.on("pageerror", e => errors.push("page: " + e.message)); p.on("console", m => m.type() === "error" && errors.push("console: " + m.text() + " " + (m.location().url || ""))); p.on("requestfailed", r => /events|blob:|about:/.test(r.url()) || errors.push("failed: " + r.url()));
  const fail = why => { throw new Error(why); }, phone = p.frameLocator("#desk iframe");
  const press = async (loc, what, times = 1) => {           // like a finger: the button has to be on the screen, still, and on top
    await loc.waitFor({ timeout: 30000 }); let a, b; const on = r => r && r.x >= 0 && r.y >= 0 && r.x + r.width <= width + 1 && r.y + r.height <= height + 1;
    for (let i = 0; i < 160; i++) { a = await loc.boundingBox(); await p.waitForTimeout(80); b = await loc.boundingBox(); if (on(b) && a && Math.hypot(a.x - b.x, a.y - b.y) < .5) break; }
    if (!on(b)) fail(`"${what}" is off the screen: ${JSON.stringify(b)}`);
    if (small && b.height < 40 && !/Start again|own phone|eyes|Both/.test(what)) fail(`"${what}" is too small for a thumb: ${Math.round(b.height)}px`);
    const x = b.x + b.width / 2, y = b.y + b.height / 2; for (let n = 0; n < times; n++) { if (n) await p.waitForTimeout(170); small ? await p.touchscreen.tap(x, y) : await p.mouse.click(x, y); }
  };
  const v = {
    p, ctx, errors, fail, phone, small, cross: () => press(p.locator("#away"), "the cross"), chip: async text => { const c = phone.locator(`.chip:has-text("${text}")`); await c.waitFor({ timeout: 30000 }); await p.waitForTimeout(750); await press(c, text); }, gone: () => p.waitForFunction(() => document.body.dataset.desk !== "1" && getComputedStyle(document.querySelector("#desk")).visibility === "hidden", null, { timeout: 5000 }).catch(() => fail("the phone did not go away")),
    words: async (re, ms = 30000) => { await p.waitForFunction(r => new RegExp(r).test(["#say", "#task .status"].map(q => document.querySelector(q).innerText).join(" ").replace(/\s+/g, " ").replace(/’/g, "'")), re, { timeout: ms }).catch(async () => fail(`never said /${re}/, it says "${(await p.innerText("#say")).replace(/\n+/g, " / ")}"`)); if (await p.evaluate(() => scrollY)) fail("the page scrolled by itself at " + re); },
    tap: async (label, times = 1) => { await phone.locator(`button:has-text("${label}")`).waitFor({ timeout: 30000 }); await p.waitForTimeout(750); await press(phone.locator(`button:has-text("${label}")`), label, times); }, click: label => press(p.locator(`main button:visible:has-text("${label}")`).first(), label),
    says: re => phone.locator("#sheet", { hasText: re }).waitFor({ timeout: 30000 }), snap: async n => { if (shots) { mkdirSync(shots, { recursive: true }); await p.screenshot({ path: `${shots}/${size}-${n}.png` }); } }
  };
  if (server) await fetch(url + "/api/reset" + ROOM, { method: "POST" });
  await p.goto(url + path + ROOM); await p.waitForSelector("#go:not([hidden])", { timeout: 60000 }); return v;
}

const ask = async v => { await v.click("Put the toys away"); await v.words("They are lined up"); await v.words("Pip isn't sure"); await v.words("so it is calling you"); };
const keep = async v => { await ask(v); await v.tap("Answer"); await v.words("on the phone"); await v.tap("Leave them"); await v.words("You said: leave them"); };
const part = (v, name) => v.p.waitForFunction(n => window.ribotaFilm.now.part.name === n, name, { timeout: 20000 });
const paths = {
  async share(v) {                               // leave them, share it, another home, a home with its own rule, start again, and all of it a second time
    for (const round of [1, 2]) {
      await keep(v); await part(v, "leave"); await part(v, "after"); await v.words("Should other homes learn"); await v.tap("Share it"); await v.words("You shared it"); await v.words("15 other homes just learned"); await v.snap("homes");
      await v.click("Try another home"); await v.words("did not need to ask"); await v.snap("another"); await v.click("Try a home with its own rule"); await v.words("still asks"); await v.tap("Answer"); await v.words("on the phone"); await v.snap("rule"); await v.tap("Leave them"); await v.words("stays in their home");
      await v.click("Start again"); await v.words("When Pip isn't sure, it asks you"); await part(v, "hero");
    }
  },
  async private(v) { await keep(v); await v.words("Should other homes learn"); await v.tap("Keep it private"); await v.words("stays in your home[^]*not shared"); await v.click("Start again"); await v.words("When Pip isn't sure, it asks you"); },
  async away(v) { await ask(v); await v.tap("Answer"); await v.tap("Put them away"); await v.words("You said: put them away"); await part(v, "away"); await v.words("A few minutes later"); await part(v, "clear"); await v.words("All put away. Every toy is in the basket"); await v.snap("away"); await v.click("Try the other answer"); await v.words("Pip asks again"); await part(v, "wait"); await v.words("Pip isn't sure"); await v.tap("Answer"); await v.tap("Leave them"); await v.words("You said: leave them"); await part(v, "leave"); },
  async double(v) {                              // a nervous double tap must never answer
    const open = async (re, say) => { await v.p.waitForTimeout(900); await v.says(re); await v.words(say); };
    await ask(v); await v.tap("Answer", 2); await open(/Put them away\?/, "on the phone"); await v.tap("Hang up", 2); await v.words("The call ended"); await v.p.waitForTimeout(1500); await v.gone(); await v.click("Call Pip back"); await open(/Put them away\?/, "on the phone"); await v.tap("Leave them"); await v.words("You said: leave them"); },
  async again(v) { await ask(v); await v.tap("Not now", 2); await v.p.waitForTimeout(1500); await v.words("did not pick up"); await v.gone(); },
  async keys(v) {                                // the keys cannot break the story, and they work while the phone is up
    await v.p.keyboard.press("1"); await v.p.keyboard.press("2"); await v.p.waitForTimeout(400); await v.words("When Pip isn't sure, it asks you"); await ask(v); await v.tap("Answer"); await v.words("on the phone"); await v.p.keyboard.press("1"); await v.p.waitForTimeout(3000); await v.words("on the phone");
    if (await v.p.evaluate(() => !document.querySelector("#next").hidden)) v.fail("the homes buttons came up during the call"); await v.p.keyboard.press("r"); await v.words("When Pip isn't sure, it asks you"); await v.words("When Pip isn't sure, it asks you"); await v.click("Put the toys away"); await v.words("Pip isn't sure"); },
  async missed(v) { await ask(v); await v.tap("Not now"); await v.words("did not pick up"); await v.gone(); await v.click("Call Pip back"); await v.words("on the phone"); await v.tap("Leave them"); await v.words("You said: leave them"); await v.words("Should other homes learn"); },
  async ignored(v) { await ask(v); await v.words("did not pick up[^]*Nothing is decided", 25000); await v.gone(); await part(v, "wait"); await v.click("Call Pip back"); await v.tap("Put them away"); await v.words("You said: put them away"); },
  async hangup(v) { await ask(v); await v.tap("Answer"); await v.words("on the phone"); await v.tap("Hang up"); await v.words("The call ended[^]*Nothing is decided"); if (/on the phone/i.test(await v.p.innerText("#task .status"))) v.fail("the task card still says you are on the phone"); await v.gone(); if (await v.phone.locator("text=Put them away").count()) v.fail("the question is still on the phone after hanging up"); await part(v, "wait"); await v.p.waitForTimeout(6000); await v.gone(); await v.snap("hung-up"); await v.click("Call Pip back"); await v.words("on the phone"); await v.tap("Leave them"); await v.words("You said: leave them"); await v.words("Should other homes learn"); },
  async messages(v) {                            // everything by tapping: ask Pip something, give the order, ask why, answer from the messages
    const chip = async text => { await v.p.waitForTimeout(750); await v.chip(text); };
    await v.click("Messages"); await chip("When do you call me?"); await v.says(/does not fit what I find/); await v.snap("chat"); { const w = await v.phone.locator("#thread .pip").last().evaluate(e => e.clientWidth / e.parentElement.clientWidth); if (w < .4) v.fail(`Pip's bubble is squeezed: ${w.toFixed(2)} of the width`); } await chip("Put the toys away"); await v.says(/On my way/); await v.words("They are lined up"); await v.words("so it is calling you"); await v.tap("Answer"); await v.words("on the phone"); await v.snap("call");
    if (await v.phone.locator("input").count()) v.fail("there is still a box to write in"); await v.tap("Hang up"); await v.words("The call ended"); await v.gone(); await v.click("Messages"); await chip("Why are you asking?"); await v.says(/looks like a game/); await v.snap("chat-open"); await v.tap("Leave them"); await v.words("You said: leave them"); await v.words("Should other homes learn"); },
  async close(v) {                               // every way to put the phone away, at every moment. It never counts as a yes
    const cross = async () => { await v.p.waitForTimeout(750); await v.cross(); }; const opened = () => v.p.waitForFunction(() => document.body.dataset.desk === "1", null, { timeout: 9000 });
    await v.click("Messages"); await cross(); await v.gone(); await v.click("Messages"); await v.chip("What if I do not pick up?"); await v.p.keyboard.press("Escape"); await v.gone(); if (!v.small) { await v.click("Messages"); await v.p.waitForTimeout(900); await v.p.mouse.click(300, Math.round(v.p.viewportSize().height * .6)); await v.gone(); } await v.click("Messages"); await opened(); await cross(); await v.gone();
    await ask(v); await opened(); await cross(); await v.words("did not pick up"); await v.gone(); await v.click("Call Pip back"); await v.words("on the phone"); await cross(); await v.words("The call ended[^]*Nothing is decided"); await v.gone(); await v.click("Messages"); await v.says(/Put them away\?/); await cross(); await v.gone(); await v.words("Nothing is decided");
    await v.click("Call Pip back"); await v.tap("Leave them"); await v.words("Should other homes learn"); await v.says(/Share it with/); await opened(); await cross(); await v.words("stays in your home[^]*not shared"); await v.gone(); await v.click("Messages"); await v.chip("What did you do?"); await v.says(/where Bob left them/); await cross(); await v.gone(); },
  async forum(v) {                               // pick an answer, take over a rule; the answer you share is posted there too
    const box = v.p.locator("#forum"), shut = async () => { await box.locator("[data-close]").click(); await v.p.waitForTimeout(700); if (await v.p.evaluate(() => getComputedStyle(document.querySelector("#forum")).visibility) !== "hidden") v.fail("the forum did not close"); };
    await v.click("Forum"); await box.locator("li").first().waitFor(); await v.p.waitForTimeout(600); await v.snap("forum"); if (await box.locator("input").count()) v.fail("there is still a box to write in");
    const orla = box.locator("li", { hasText: "Orla" }); await orla.locator("text=Until she says it is done").click(); await orla.locator(".you", { hasText: "Until she says it is done." }).waitFor(); if (await orla.locator("[data-pick]").count()) v.fail("you can answer the same question twice"); const cat = box.locator("li", { hasText: "sleeping cat" }); await cat.locator("[data-use]").click(); await cat.locator("text=Pip uses it").waitFor(); await cat.locator("text=10 homes use it").waitFor(); await v.snap("forum-used");
    await shut(); await v.click("Forum"); await v.p.waitForTimeout(700); await v.p.keyboard.press("Escape"); await v.p.waitForTimeout(700); await keep(v); await v.words("Should other homes learn"); await v.tap("Share it"); await v.words("15 other homes just learned"); await v.click("Forum"); await box.locator("li.mine", { hasText: "Toys a child is still playing with stay out." }).locator("text=15 homes use it").waitFor(); await v.snap("forum-shared"); },
  async calm(v) { if (!await v.p.evaluate(() => Object.values(window.ribotaFilm.parts).every(p => !p.video))) v.fail("video was loaded with reduced motion"); await keep(v); await v.words("Should other homes learn"); await v.tap("Share it"); await v.words("15 other homes just learned"); await v.snap("calm-homes"); },
  async battery(v) { await keep(v); await v.words("Should other homes learn"); await v.tap("Share it"); await v.words("15 other homes just learned"); },
  async offline(v) { await v.p.evaluate(async () => { await window.ribotaFilm.rest; }); await v.p.waitForLoadState("networkidle"); await v.p.waitForTimeout(800); await v.ctx.setOffline(true); await paths.share(v); await v.snap("offline"); }
};
const extra = { calm: { reducedMotion: "reduce" } };
if (server) {
  const second = async v => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), q = await c.newPage(); q.on("pageerror", e => v.errors.push("phone: " + e.message)); await q.goto(url + "/phone" + ROOM); await q.waitForTimeout(750); await q.tap("text=Let Pip call me"); await v.click("Yes, it is mine"); return q; };
  const ring = async v => { await v.click("Use my own phone"); await v.p.waitForSelector("#join:not([hidden]) svg"); const q = await second(v); await v.words("Pip isn't sure", 40000); await q.waitForSelector("text=is calling", { timeout: 30000 }); await v.p.waitForTimeout(1200); if (await v.p.evaluate(() => document.body.dataset.desk === "1")) v.fail("the phone on the big screen rang too"); return q; };
  Object.assign(paths, {
    async phone(v) { const q = await ring(v); await q.waitForTimeout(750); await q.tap("text=Answer"); await v.words("on the phone"); await q.waitForTimeout(750); await q.tap("text=Leave them"); await v.words("You said: leave them"); await q.waitForSelector("text=Share it with", { timeout: 20000 }); await q.waitForTimeout(750); await q.tap("button:has-text('Share it')"); await v.words("15 other homes just learned"); },
    async closed(v) { const q = await ring(v); await q.waitForTimeout(750); await q.tap("text=Answer"); await v.words("on the phone"); await q.close({ runBeforeUnload: false }); await v.words("The call ended|went away", 40000); await part(v, "wait"); await v.words("(call ended|went away)[^]*Nothing is decided", 40000); await v.snap("phone-lost"); await v.click("Answer here"); await v.tap("Answer"); await v.tap("Leave them"); await v.words("You said: leave them"); },
    async refused(v) { await v.click("Use my own phone"); const c = await browser.newContext(), q = await c.newPage(); await q.goto(url + "/phone" + ROOM); await q.waitForTimeout(750); await q.click("text=Let Pip call me"); await v.click("No"); await q.waitForSelector("text=was not let in", { timeout: 15000 }); await ask(v); await q.waitForTimeout(1500); if (!await q.locator("text=was not let in").isVisible()) v.fail("a phone that was not let in rang"); await v.tap("Answer"); await v.tap("Leave them"); await v.words("You said: leave them"); }
  }); delete paths.offline;
}
for (const size of sizes) for (const [name, run] of Object.entries(paths)) {
  if (only && !only.includes(name) || size.split("x")[0] < 600 && ["phone", "closed", "refused"].includes(name)) continue;   // on a phone there is no second phone to join with
  const t = Date.now(); let v;
  try {
    v = await visitor(size, extra[name]);
    if (name === "battery") { await v.ctx.addInitScript(() => { HTMLMediaElement.prototype.play = function () { return Promise.reject(new DOMException("saving battery", "NotAllowedError")); }; }); if (server) await fetch(url + "/api/reset" + ROOM, { method: "POST" }); await v.p.reload(); await v.p.waitForSelector("#go:not([hidden])"); }
    await run(v); if (v.errors.length) v.fail(v.errors.join(" | ")); console.log("PASS", size, name, ((Date.now() - t) / 1000).toFixed(0) + "s");
  } catch (e) { bad++; console.log("FAIL", size, name, "|", e.message.split("\n")[0], v?.errors.length ? "| " + v.errors.join(" | ") : ""); await v?.p.screenshot({ path: `${shots || "/tmp"}/fail-${size}-${name}.png` }).catch(() => {}); }
  for (const c of browser.contexts()) await c.close();
}
await browser.close(); console.log(bad ? `${bad} FAILED` : "ALL PASS"); process.exit(bad ? 1 : 0);
