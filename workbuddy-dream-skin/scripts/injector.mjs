import { execFile as execFileCallback } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

function parseArgs(argv) {
  const options = { mode: "watch", port: null, timeoutMs: 30000, screenshot: null, reload: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--port") options.port = Number(argv[++index]);
    else if (arg === "--discover") options.mode = "discover";
    else if (arg === "--once") options.mode = "once";
    else if (arg === "--watch") options.mode = "watch";
    else if (arg === "--verify") options.mode = "verify";
    else if (arg === "--remove") options.mode = "remove";
    else if (arg === "--timeout-ms") options.timeoutMs = Number(argv[++index]);
    else if (arg === "--screenshot") options.screenshot = path.resolve(argv[++index]);
    else if (arg === "--reload") options.reload = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (options.port !== null && (!Number.isInteger(options.port) || options.port < 1024 || options.port > 65535)) {
    throw new Error(`Invalid port: ${options.port}`);
  }
  if (!Number.isInteger(options.timeoutMs) || options.timeoutMs < 250) throw new Error(`Invalid timeout: ${options.timeoutMs}`);
  return options;
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function withTimeout(promise, milliseconds, label) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} timed out after ${milliseconds}ms`)), milliseconds); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url, timeoutMs = 1800) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function findWorkBuddyPorts() {
  if (process.platform !== "win32") throw new Error("WorkBuddy Dream Skin currently supports Windows only.");
  const command = String.raw`
    $processes = @(Get-CimInstance Win32_Process -Filter "Name = 'WorkBuddy.exe'" -ErrorAction SilentlyContinue |
      Where-Object { $_.CommandLine -notmatch '--type=' -and $_.CommandLine -notmatch 'sidecar-entry\.js' } |
      Select-Object -ExpandProperty ProcessId)
    if ($processes.Count -eq 0) { '[]'; exit 0 }
    $ports = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
      Where-Object { $_.OwningProcess -in $processes -and $_.LocalAddress -in @('127.0.0.1','::1') } |
      Select-Object -ExpandProperty LocalPort -Unique)
    $ports | ConvertTo-Json -Compress
  `;
  const { stdout } = await execFile("powershell.exe", ["-NoProfile", "-Command", command], { windowsHide: true, timeout: 8000 });
  const output = stdout.trim();
  if (!output || output === "null") return [];
  const parsed = JSON.parse(output);
  return (Array.isArray(parsed) ? parsed : [parsed]).map(Number).filter((port) => Number.isInteger(port));
}

function isMainTarget(target) {
  if (target.type !== "page") return false;
  let url = target.url || "";
  try { url = decodeURIComponent(url); } catch {}
  return url.includes("/resources/app.asar/renderer/index.html");
}

async function validateEndpoint(port) {
  const [version, allTargets] = await Promise.all([
    fetchJson(`http://127.0.0.1:${port}/json/version`),
    fetchJson(`http://127.0.0.1:${port}/json/list`),
  ]);
  const userAgent = version["User-Agent"] || "";
  if (!userAgent.includes("WorkBuddy/")) throw new Error(`Port ${port} is not WorkBuddy.`);
  const targets = (Array.isArray(allTargets) ? allTargets : [allTargets]).filter(isMainTarget);
  if (!targets.length) throw new Error(`Port ${port} has no WorkBuddy renderer target.`);
  return { port, browser: version.Browser || null, userAgent, targets };
}

async function discoverEndpoint(options, timeoutMs = options.timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const candidates = options.port === null ? await findWorkBuddyPorts() : [options.port];
      for (const port of candidates) {
        try { return await validateEndpoint(port); } catch (error) { lastError = error; }
      }
      if (!candidates.length) lastError = new Error("No listening WorkBuddy browser process was found.");
    } catch (error) {
      lastError = error;
    }
    await delay(350);
  }
  throw new Error(`WorkBuddy CDP discovery failed: ${lastError?.message || "timed out"}`);
}

class CdpSession {
  constructor(target) {
    this.target = target;
    this.ws = new WebSocket(target.webSocketDebuggerUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
  }

  async open() {
    this.ws.addEventListener("message", (event) => this.onMessage(event));
    this.ws.addEventListener("close", () => {
      this.closed = true;
      for (const waiter of this.pending.values()) waiter.reject(new Error("CDP socket closed"));
      this.pending.clear();
    });
    await withTimeout(new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    }), 5000, "CDP socket open");
    await this.send("Runtime.enable");
    await this.send("Page.enable");
    return this;
  }

  onMessage(event) {
    const message = JSON.parse(String(event.data));
    if (message.id) {
      const waiter = this.pending.get(message.id);
      if (!waiter) return;
      this.pending.delete(message.id);
      if (message.error) waiter.reject(new Error(`${message.error.message} (${message.error.code})`));
      else waiter.resolve(message.result);
      return;
    }
    for (const listener of this.listeners.get(message.method) || []) listener(message.params || {});
  }

  on(method, listener) {
    const listeners = this.listeners.get(method) || [];
    listeners.push(listener);
    this.listeners.set(method, listeners);
  }

  send(method, params = {}) {
    if (this.closed) return Promise.reject(new Error("CDP session is closed"));
    const timeoutMs = method === "Page.captureScreenshot" ? 45000 : 15000;
    return withTimeout(new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    }), timeoutMs, method);
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: false });
    if (result.exceptionDetails) {
      const detail = result.exceptionDetails.exception?.description || result.exceptionDetails.text;
      throw new Error(`Renderer evaluation failed: ${detail}`);
    }
    return result.result?.value;
  }

  close() {
    if (!this.closed) this.ws.close();
    this.closed = true;
  }
}

async function loadPayload() {
  const heroPath = path.join(root, "assets", "abstract-hero.svg");
  const portraitPath = path.join(root, "assets", "abstract-portrait.svg");
  const polaroidPath = path.join(root, "assets", "abstract-polaroid.svg");
  let heroAssetPath = heroPath;
  try { await fs.stat(heroPath); } catch { heroAssetPath = portraitPath; }
  const toSvgDataUrl = async (assetPath) => {
    const svg = await fs.readFile(assetPath, "utf8");
    if (!/^\s*<svg\b/i.test(svg)) throw new Error(`Theme asset is not an SVG: ${assetPath}`);
    return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
  };
  const [css, template, abstractHeroDataUrl, abstractTaskPortraitDataUrl, abstractPolaroidDataUrl] = await Promise.all([
    fs.readFile(path.join(root, "assets", "workbuddy-dream-skin.css"), "utf8"),
    fs.readFile(path.join(root, "assets", "renderer-inject.js"), "utf8"),
    toSvgDataUrl(heroAssetPath),
    toSvgDataUrl(portraitPath),
    toSvgDataUrl(polaroidPath),
  ]);
  return template
    .replace("__WORKBUDDY_CSS_JSON__", JSON.stringify(css))
    .replace("__WORKBUDDY_ABSTRACT_HERO_JSON__", JSON.stringify(abstractHeroDataUrl))
    .replace("__WORKBUDDY_ABSTRACT_TASK_PORTRAIT_JSON__", JSON.stringify(abstractTaskPortraitDataUrl))
    .replace("__WORKBUDDY_ABSTRACT_POLAROID_JSON__", JSON.stringify(abstractPolaroidDataUrl));
}

async function connectTarget(target) {
  return new CdpSession(target).open();
}

async function removeFromSession(session) {
  return session.evaluate(`(() => {
    window.__WORKBUDDY_DREAM_SKIN_DISABLED__ = true;
    const state = window.__WORKBUDDY_DREAM_SKIN_STATE__;
    if (state?.cleanup) return state.cleanup();
    document.documentElement?.classList.remove('workbuddy-dream-skin');
    document.documentElement?.style.removeProperty('--wb-dream-abstract-hero');
    document.documentElement?.style.removeProperty('--wb-dream-abstract-task-portrait');
    document.documentElement?.style.removeProperty('--wb-dream-abstract-polaroid');
    document.documentElement?.style.removeProperty('--wb-dream-hero');
    document.documentElement?.style.removeProperty('--wb-dream-polaroid');
    document.getElementById('workbuddy-dream-skin-style')?.remove();
    document.getElementById('workbuddy-dream-hero')?.remove();
    document.getElementById('workbuddy-dream-chrome')?.remove();
    return true;
  })()`);
}

async function verifySession(session) {
  return session.evaluate(`(() => {
    const box = (node) => {
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      return { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };
    };
    const visible = (node) => {
      if (!node) return false;
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
    };
    const taskMain = document.querySelector('.main-content--chat');
    const taskPresent = Boolean(taskMain && visible(taskMain));
    const main = taskPresent ? taskMain : document.querySelector('.main-content');
    const homePresent = Boolean(document.querySelector('.main-content--welcome'));
    const editable = [...document.querySelectorAll('[role="textbox"], [contenteditable="true"]')]
      .find((node) => visible(node) && String(node.className).includes('editable'));
    const composer = document.querySelector('.wb-home-composer') || editable?.closest('section') || editable?.parentElement?.parentElement;
    const workspace = document.querySelector('.dropdown-selector__trigger');
    const hero = document.getElementById('workbuddy-dream-hero');
    const chrome = document.getElementById('workbuddy-dream-chrome');
    const taskBackdrop = taskPresent && main ? getComputedStyle(main, '::before') : null;
    const result = {
      installed: document.documentElement.classList.contains('workbuddy-dream-skin'),
      version: window.__WORKBUDDY_DREAM_SKIN_STATE__?.version || null,
      stylePresent: Boolean(document.getElementById('workbuddy-dream-skin-style')),
      homePresent,
      taskPresent,
      hero: box(hero),
      heroPointerEvents: hero ? getComputedStyle(hero).pointerEvents : null,
      taskBackdropPointerEvents: taskBackdrop?.pointerEvents || null,
      taskBackdropImage: taskBackdrop?.backgroundImage || null,
      sceneCards: document.querySelectorAll('.wb-scene-tabs__pill').length,
      quickActions: document.querySelectorAll('.quick-actions__item').length,
      chromePresent: Boolean(chrome),
      sidebar: box(document.querySelector('.conversation-sidebar')),
      main: box(main),
      composer: box(composer),
      editable: box(editable),
      workspace: box(workspace),
      workspaceNativeButton: Boolean(workspace?.matches('button')),
      documentOverflow: {
        x: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        y: document.documentElement.scrollHeight > document.documentElement.clientHeight,
      },
    };
    result.pass = result.installed && result.stylePresent && Boolean(result.sidebar) && Boolean(result.main) &&
      Boolean(result.composer) && Boolean(result.editable) && !result.documentOverflow.x &&
      (!result.homePresent || (Boolean(result.hero) && result.heroPointerEvents === 'none' &&
        result.sceneCards >= 3 && result.quickActions >= 4 && Boolean(result.workspace) && result.workspaceNativeButton)) &&
      (!result.taskPresent || (!result.hero && result.taskBackdropPointerEvents === 'none' && result.taskBackdropImage !== 'none'));
    return result;
  })()`);
}

async function waitForVerifiedSession(session, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let result;
  while (Date.now() < deadline) {
    result = await verifySession(session);
    if (result.pass) return result;
    await delay(400);
  }
  return result;
}

async function capture(session, outputPath) {
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await session.send("Page.bringToFront");
  await session.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await session.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await delay(450);
  const result = await session.send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
  await fs.writeFile(outputPath, Buffer.from(result.data, "base64"));
}

async function runOneShot(options) {
  const endpoint = await discoverEndpoint(options);
  const payload = (options.mode === "once" || options.reload) ? await loadPayload() : null;
  const results = [];
  for (let index = 0; index < endpoint.targets.length; index += 1) {
    const target = endpoint.targets[index];
    const session = await connectTarget(target);
    try {
      if (options.mode === "remove") await removeFromSession(session);
      else if (options.mode === "once") await session.evaluate(payload);
      if (options.reload) {
        await session.send("Page.reload", { ignoreCache: true });
        await delay(1500);
        if (options.mode !== "remove") await session.evaluate(payload);
      }
      const result = options.mode === "remove"
        ? await session.evaluate("!document.documentElement.classList.contains('workbuddy-dream-skin')")
        : (options.mode === "once" || options.reload)
          ? await waitForVerifiedSession(session, options.timeoutMs)
          : await verifySession(session);
      results.push({ targetId: target.id, title: target.title, url: target.url, result });
      if (options.screenshot && index === 0) await capture(session, options.screenshot);
    } finally {
      session.close();
    }
  }
  const output = { mode: options.mode, port: endpoint.port, browser: endpoint.browser, targets: results };
  console.log(JSON.stringify(output, null, 2));
  if (options.mode === "verify" && results.some((item) => !item.result?.pass)) process.exitCode = 2;
  if (options.mode === "remove" && results.some((item) => item.result !== true)) process.exitCode = 3;
}

async function runWatch(options) {
  const payload = await loadPayload();
  const sessions = new Map();
  let activePort = null;
  let stopping = false;
  const stop = () => { stopping = true; };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  while (!stopping) {
    let endpoint;
    try { endpoint = await discoverEndpoint(options, 2500); } catch (error) {
      console.error(`[workbuddy-dream-skin] ${new Date().toISOString()} ${error.message}`);
      await delay(900);
      continue;
    }
    if (activePort !== null && activePort !== endpoint.port) {
      for (const session of sessions.values()) session.close();
      sessions.clear();
    }
    activePort = endpoint.port;
    const activeIds = new Set(endpoint.targets.map((target) => target.id));
    for (const [id, session] of sessions) {
      if (!activeIds.has(id) || session.closed) { session.close(); sessions.delete(id); }
    }
    for (const target of endpoint.targets) {
      if (sessions.has(target.id)) continue;
      try {
        const session = await connectTarget(target);
        session.on("Page.loadEventFired", () => {
          setTimeout(() => session.evaluate(payload).catch((error) => console.error(`[workbuddy-dream-skin] reinject failed: ${error.message}`)), 250);
        });
        await session.evaluate(payload);
        sessions.set(target.id, session);
        console.log(`[workbuddy-dream-skin] injected ${target.id} on 127.0.0.1:${endpoint.port}`);
      } catch (error) {
        console.error(`[workbuddy-dream-skin] inject failed for ${target.id}: ${error.message}`);
      }
    }
    await delay(900);
  }
  for (const session of sessions.values()) session.close();
}

const options = parseArgs(process.argv.slice(2));
if (options.mode === "discover") {
  const endpoint = await discoverEndpoint(options);
  console.log(JSON.stringify({ port: endpoint.port, browser: endpoint.browser, userAgent: endpoint.userAgent, targetCount: endpoint.targets.length }, null, 2));
} else if (options.mode === "watch") {
  await runWatch(options);
} else {
  await runOneShot(options);
}
