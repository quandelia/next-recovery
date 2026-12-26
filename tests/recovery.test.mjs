import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRecovery } from "../dist/index.js";

const origin = "https://example.test/";
const chunk = "/_next/static/chunks/app/layout-123.js?dpl=a";
let browser;
before(async () => {
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
});

async function visit(
  t,
  {
    props,
    src = chunk,
    version = "a",
    offline = false,
    blocked = false,
    early = false,
  } = {},
) {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  const requests = [];
  if (blocked)
    await page.addInitScript(() => {
      Object.defineProperty(window, "sessionStorage", {
        get() {
          throw new Error("blocked");
        },
      });
    });
  const script = renderToStaticMarkup(NextRecovery(props));
  await page.route("**/*", (route) => {
    const req = route.request();
    requests.push(req.method() + " " + req.resourceType());
    if (offline && req.resourceType() === "fetch") return route.abort();
    if (req.url() !== origin)
      return route.fulfill({ status: 404, body: "Not Found" });
    const id = req.isNavigationRequest() ? "a" : version;
    const asset = src ? `<script src="${src}"></script>` : "";
    return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: `<!doctype html><html data-dpl-id="${id}"><head>${early ? asset + script : script + asset}</head><body><input></body></html>`,
    });
  });
  await page.goto(origin, { waitUntil: "commit" });
  return { page, requests, dialog: page.getByRole("dialog") };
}

test("retries a missing initial chunk once, even across a reload", async (t) => {
  const { dialog, requests } = await visit(t);
  await dialog.waitFor();
  assert.equal(requests.filter((r) => r === "GET document").length, 2);
  assert.match(await dialog.innerText(), /couldn't load/);
});

test("manual mode localizes a confirmed deployment change and survives a replaced body", async (t) => {
  const updated = "Mise à jour <script>alert(1)</script>";
  const { page, dialog, requests } = await visit(t, {
    version: "b",
    props: { autoReload: false, messages: { updated, reload: "Actualiser" } },
  });
  await dialog.getByText(updated).waitFor();
  await page.evaluate(() =>
    document.body.replaceWith(document.createElement("body")),
  );
  await dialog.getByRole("button", { name: "Actualiser" }).waitFor();
  assert.equal(await dialog.locator("script").count(), 0);
  assert.equal(requests.filter((r) => r === "GET document").length, 1);
});

for (const mode of ["offline", "blocked"]) {
  test(mode + " offers manual recovery without a reload loop", async (t) => {
    const { dialog, requests } = await visit(t, { [mode]: true });
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /couldn't load/);
    assert.equal(requests.filter((r) => r === "GET document").length, 1);
  });
}

test("no traffic on success, and no automatic reload after typing", async (t) => {
  const { page, dialog, requests } = await visit(t, { src: null });
  await page.locator("input").fill("draft");
  assert.deepEqual(requests, ["GET document"]);
  await page.evaluate((src) => {
    const el = document.createElement("script");
    el.src = src;
    document.head.append(el);
  }, chunk);
  await dialog.waitFor();
  assert.equal(await page.locator("input").inputValue(), "draft");
  assert.equal(requests.filter((r) => r === "GET document").length, 1);
});

for (const src of ["/tracking.js", "https://other.test" + chunk]) {
  test("ignores " + src, async (t) => {
    const { page, requests } = await visit(t, { src });
    await page.waitForLoadState();
    assert.deepEqual(requests, ["GET document", "GET script"]);
  });
}

test("catches a script that failed before the inline listener ran", async (t) => {
  const { dialog } = await visit(t, {
    early: true,
    props: { autoReload: false },
  });
  await dialog.waitFor();
});

test("keeps a form intact when typing starts during the missing script check", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  const probe = Promise.withResolvers();
  await page.route("**/*", (route) => {
    const req = route.request();
    if (req.method() === "HEAD") {
      probe.resolve(route);
      return;
    }
    if (req.url() !== origin) return route.fulfill({ status: 404 });
    const script = renderToStaticMarkup(NextRecovery());
    return route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><head>${script}</head><body><input><script src="${chunk}"></script></body>`,
    });
  });
  await page.goto(origin);
  const request = await probe.promise;
  await page.fill("input", "draft");
  await request.fulfill({ status: 404 });
  await page.getByRole("dialog").waitFor();
  assert.equal(await page.inputValue("input"), "draft");
});

test("the manual button works while hydration blocks clicks at the document", async (t) => {
  const { page, dialog, requests } = await visit(t, {
    props: { autoReload: false },
  });
  await dialog.waitFor();
  await page.evaluate(() =>
    document.addEventListener("click", (e) => e.stopPropagation(), true),
  );
  await Promise.all([
    page.waitForEvent("framenavigated"),
    dialog.getByRole("button").click(),
  ]);
  assert.equal(requests.filter((r) => r === "GET document").length, 2);
});
