"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { chromium } = require("playwright");
const AxeBuilder = require("@axe-core/playwright").default;

const root = path.join(__dirname, "../dist");
const evidence = path.join(__dirname, "../evidence");
const prefix = "/engineering-portfolio/";
const files = fs.readFileSync(path.join(root, "../public.sha256"), "utf8")
  .trim().split("\n").map(line => line.slice(66));
const types = {html:"text/html", css:"text/css", js:"text/javascript", png:"image/png", webm:"video/webm"};
const server = http.createServer((req, res) => {
  const file = req.url.slice(prefix.length) || "index.html";
  if (!req.url.startsWith(prefix) || !files.includes(file)) return res.writeHead(404).end();
  res.setHeader("Content-Type", types[file.split(".").pop()]);
  res.end(fs.readFileSync(path.join(root, file)));
});

async function simulate(page) {
  // Exercise Helpdesk sandbox
  let hdText = await page.locator("#hd-output").innerText();
  if (!hdText.includes("attempt to write a readonly database")) throw new Error("INC-01 failure excerpt missing");
  await page.click('[data-hd-incident="INC-02"]');
  await page.click('[data-hd-step="remediate"]');
  hdText = await page.locator("#hd-output").innerText();
  if (!hdText.includes('"replayed":true')) throw new Error("INC-02 replay excerpt missing");
  await page.click('[data-hd-incident="INC-03"]');
  await page.click('[data-hd-step="failure"]');
  hdText = await page.locator("#hd-output").innerText();
  if (!hdText.includes("database is locked")) throw new Error("INC-03 lock excerpt missing");
  await page.click('[data-hd-step="remediate"]');
  hdText = await page.locator("#hd-output").innerText();
  if (!hdText.includes("version=3")) throw new Error("INC-03 version=3 recovery excerpt missing");
  await page.click('[data-hd-step="customer"]');
  hdText = await page.locator("#hd-output").innerText();
  if (!hdText.includes("stuck background database write lock")) throw new Error("INC-03 customer note missing");
  console.log("  OK: Helpdesk INC-01/02/03 stepper verified.");

  // Exercise Mission Control sandbox
  await page.selectOption("#mc-outcome", "500");
  await page.click("#mc-submit-task");
  const mcMsg1 = await page.locator("#mc-panel-a-msg").innerText();
  const mcEd1 = await page.locator("#mc-editor-state").innerText();
  if (!mcMsg1.includes("Save outcome uncertain") || !mcEd1.includes("Closed")) {
    throw new Error(`Mission Control ambiguous save unexpected: ${mcEd1} / ${mcMsg1}`);
  }
  await page.click("#mc-signout-b");
  const mcSess = await page.locator("#mc-session-state").innerText();
  if (!mcSess.includes("Cleared")) throw new Error(`Mission Control logout fence unexpected: ${mcSess}`);
  await page.click('[data-mc-mode="actual"]');
  const mcBanner = await page.locator("#mc-mode-banner").innerText();
  if (!mcBanner.includes("Live dispatch disabled")) throw new Error("Actual audit banner missing live dispatch note");
  await page.click("#mc-reconcile");
  const mcRec = await page.locator("#mc-reconcile-msg").innerText();
  if (!mcRec.includes("no_child_created") || !mcRec.includes("Failed")) {
    throw new Error(`Mission Control reconcile unexpected: ${mcRec}`);
  }
  console.log("  OK: Mission Control sandboxes verified.");

  // Exercise Enquiry Recovery sandbox
  await page.click("#enq-submit-a");
  await page.click("#enq-sync-b");
  const devBText = await page.locator("#enq-dev-b-list").innerText();
  if (!devBText.includes("River Finch")) throw new Error("Device B sync failed");
  await page.click("#enq-dropped-retry");
  await page.click("#enq-dropped-retry");
  let enqStat = await page.locator("#enq-status").innerText();
  if (!enqStat.includes("replayed: true") || !enqStat.includes("total rows: 2")) {
    throw new Error(`Dropped 201 retry unexpected: ${enqStat}`);
  }
  await page.click("#enq-urgent-dup");
  enqStat = await page.locator("#enq-status").innerText();
  if (!enqStat.includes("preserved owner") || !enqStat.includes("freed slot")) {
    throw new Error(`Urgent duplicate unexpected: ${enqStat}`);
  }
  await page.click("#enq-compete");
  enqStat = await page.locator("#enq-status").innerText();
  if (!enqStat.includes("409 Conflict") || !enqStat.includes("Owner Alex preserved")) {
    throw new Error(`Competing handoff unexpected: ${enqStat}`);
  }
  await page.click("#enq-reset");
  const resetText = await page.locator("#enq-dev-a-list").innerText();
  if (!resetText.includes("Queue empty.")) throw new Error("Sandbox reset failed");
  console.log("  OK: Enquiry Recovery two-device sandbox verified.");
}

async function verify(browser, width, height) {
  const base = 'http://127.0.0.1:' + server.address().port + prefix;
  const ctx = await browser.newContext({ viewport: {width, height}, reducedMotion:"reduce", serviceWorkers:"block" });
  const errors = [];
  await ctx.route("**/*", route => {
    const req = route.request();
    if (req.method() === "GET" && req.url().startsWith(base)) return route.continue();
    errors.push(req.url());
    return route.abort();
  });
  const page = await ctx.newPage();
  page.on("pageerror", err => errors.push(err.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("response", res => { if (!res.ok()) errors.push(res.url()); });
  await page.goto(base);
  const links = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map(el => el.id);
    if (new Set(ids).size !== ids.length) throw Error("Duplicate id");
    const external = [];
    for (const a of document.links) {
      const href = a.getAttribute("href");
      if (!href.startsWith("#")) external.push(href);
      else if (!ids.includes(href.slice(1))) throw Error(href);
    }
    return external;
  });
  assert.deepEqual(links, [
    "https://github.com/nexus001232/helpdesk-ticketing-system",
    "https://github.com/nexus001232/jarvis-os-community",
    "https://github.com/nexus001232/engineering-portfolio/tree/main/enquiry-recovery"
  ]);
  const media = await page.evaluate(async () => {
    for (const img of document.images) {
      img.loading = "eager";
      await img.decode();
    }
    return [...document.querySelectorAll("img, video")].map(el => el.getAttribute("src"));
  });
  assert.deepEqual(media.sort(), files.filter(f => /\.(png|webm)$/.test(f)).sort());
  async function layout() {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("button, select, a.btn")]
      .filter(el => el.getBoundingClientRect().right > innerWidth).map(el => el.innerText)), []);
  }
  await layout();
  await page.screenshot({path:path.join(evidence, width+".png")});
  if (width === 390 || width === 1440) {
    await page.screenshot({path:path.join(evidence, width+"-full.png"), fullPage:true});
    for (const summary of await page.locator("summary").all()) await summary.click();
    for (const video of await page.locator("video").all()) {
      await video.evaluate(v => v.play());
      await page.waitForFunction(v => v.currentTime > 0 && v.videoWidth && Number.isFinite(v.duration),
        await video.elementHandle(), {timeout:5000});
      await video.evaluate(v => v.pause());
    }
    const audit = await new AxeBuilder({page}).analyze();
    assert.deepEqual(audit.violations.map(v => [v.id, v.nodes.map(n => n.target)]), []);
    await simulate(page);
    await layout();
  }
  await ctx.close();
  assert.deepEqual(errors, []);
  console.log(width, height, "passed");
}

async function main() {
  fs.mkdirSync(evidence, {recursive:true});
  for (const file of ["index.html","styles.css","app.js"]) {
    assert.doesNotMatch(fs.readFileSync(path.join(root,file),"utf8"),
      /\/home\/|thr_[a-z0-9]+|cr_child_|github\.com\/nexus001232\/jarvis-os(?!-community)|BEGIN .*PRIVATE KEY|gh[pousr]_[\w]{30,}/i);
  }
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  const browser = await chromium.launch();
  try {
    for (const size of [[1440,900],[390,844],[320,700],[768,1024],[1024,768]]) await verify(browser,...size);
  } finally {
    await browser.close();
  }
}
main().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => server.close());
