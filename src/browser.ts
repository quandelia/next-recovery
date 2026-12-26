const options = (document.currentScript as HTMLScriptElement).dataset;
const deployment = document.documentElement.dataset.dplId;
let untouched = true;
let handled = false;

/* Only retry an untouched initial load. A slow connection can leave the
   document loading long after a visitor has started using the page. */
function stopRetry() {
  untouched = false;
}

for (const event of ["pointerdown", "keydown", "input", "submit", "pagehide"]) {
  window.addEventListener(event, stopRetry, { once: true, capture: true });
}

function canRetry() {
  if (!untouched) return false;
  try {
    const key = "next-recovery:retry";
    const now = Date.now();
    if (now - Number(sessionStorage.getItem(key)) < 60_000) return false;
    sessionStorage.setItem(key, String(now));
    return true;
  } catch {
    // Without a retry marker a persistent failure could reload forever.
    return false;
  }
}

/* The root error boundary can replace the whole document body. Keep the
   native dialog available even if React fails during hydration. */
function showMessage() {
  const dialog = document.createElement("dialog");
  dialog.style.cssText =
    "background:Canvas;color:CanvasText;max-width:min(24rem,80vw);border:0;border-radius:1rem;padding:1.5rem;font:1rem/1.5 system-ui;box-shadow:0 6px 40px #0003";
  const message = document.createElement("p");
  message.style.margin = "0 0 1rem";
  message.textContent = options.failed!;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = options.reload!;
  button.style.cssText =
    "background:CanvasText;color:Canvas;font:inherit;border:0;border-radius:.5rem;padding:.5rem 1rem;cursor:pointer";
  // React may intercept clicks at the document while hydration is blocked.
  function reload(event: MouseEvent) {
    if (event.target !== button) return;
    event.stopPropagation();
    location.reload();
  }
  window.addEventListener("click", reload, true);
  dialog.append(message, button);
  function mount() {
    if (!document.body || dialog.isConnected) return;
    document.body.append(dialog);
    dialog.showModal();
  }
  const observer = new MutationObserver(mount);
  observer.observe(document, { childList: true, subtree: true });
  dialog.onclose = () => {
    observer.disconnect();
    window.removeEventListener("click", reload, true);
  };
  mount();
  return message;
}

/* Probe only failed Next.js scripts. Errors from analytics or third-party
   scripts must never cause a page reload. */
async function missing(src: string) {
  try {
    const { status } = await fetch(src, {
      method: "HEAD",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
    return status === 404 || status === 410;
  } catch {
    return false;
  }
}

async function recover(src: string) {
  if (
    handled ||
    !src.startsWith(location.origin + "/") ||
    !new URL(src).pathname.includes("/_next/static/")
  )
    return;
  handled = true;
  if (
    document.readyState !== "complete" &&
    untouched &&
    options.auto === "true" &&
    (await missing(src)) &&
    canRetry()
  ) {
    location.reload();
    return;
  }

  const message = showMessage();
  if (!deployment) return;
  try {
    const page = await fetch(location.href, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
    if (!page.ok || !page.headers.get("content-type")?.includes("text/html"))
      return;
    const current = (await page.text()).match(
      /<html\b[^>]*\sdata-dpl-id="([^"]+)"/i,
    )?.[1];
    if (current && deployment !== current)
      message.textContent = options.updated!;
  } catch {
    // Never claim there is an update without a different deployment ID.
  }
}

window.addEventListener(
  "error",
  (event) => {
    const script = event.target;
    if (script instanceof HTMLScriptElement) void recover(script.src);
  },
  true,
);

// Next can place async scripts before the contents of the layout's head.
for (const entry of performance.getEntriesByType(
  "resource",
) as PerformanceResourceTiming[]) {
  if (
    entry.initiatorType === "script" &&
    (entry.responseStatus === 404 || entry.responseStatus === 410)
  ) {
    void recover(entry.name);
  }
}
