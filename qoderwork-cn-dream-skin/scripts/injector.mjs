import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const defaultDataDir = process.env.QODERWORK_CN_DATA_DIR || path.join(process.env.APPDATA || "", "QoderWork CN");

function parseArgs(argv) {
  const options = {
    mode: "watch",
    port: null,
    dataDir: defaultDataDir,
    timeoutMs: 30000,
    screenshot: null,
    reload: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--port") options.port = Number(argv[++index]);
    else if (arg === "--data-dir") options.dataDir = path.resolve(argv[++index]);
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
  if (!Number.isInteger(options.timeoutMs) || options.timeoutMs < 250) {
    throw new Error(`Invalid timeout: ${options.timeoutMs}`);
  }
  if (!options.dataDir) throw new Error("QoderWork data directory could not be resolved. Pass --data-dir explicitly.");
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
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${milliseconds}ms`)), milliseconds);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function isMainTarget(target) {
  if (target.type !== "page") return false;
  let url = target.url;
  try { url = decodeURIComponent(url); } catch {}
  return url.startsWith("file:///") && url.includes("/resources/app.asar/out/renderer/index.html");
}

async function fetchJson(url, timeoutMs = 1500) {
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

async function readActivePort(dataDir) {
  const activePortPath = path.join(dataDir, "DevToolsActivePort");
  const content = await fs.readFile(activePortPath, "utf8");
  const port = Number(content.split(/\r?\n/, 1)[0]);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error(`Invalid DevToolsActivePort in ${activePortPath}`);
  }
  return { port, activePortPath };
}

async function validateEndpoint(port, dataDir) {
  const [version, allTargets] = await Promise.all([
    fetchJson(`http://127.0.0.1:${port}/json/version`),
    fetchJson(`http://127.0.0.1:${port}/json/list`),
  ]);
  const userAgent = version["User-Agent"] || "";
  if (!userAgent.includes("QoderWorkCN/")) {
    throw new Error(`Port ${port} is not QoderWork CN.`);
  }
  const targets = allTargets.filter(isMainTarget);
  if (!targets.length) throw new Error(`Port ${port} has no QoderWork main renderer target.`);
  return {
    port,
    dataDir,
    browser: version.Browser || null,
    userAgent,
    targets,
  };
}

async function discoverEndpoint(options, timeoutMs = options.timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const candidate = options.port === null
        ? await readActivePort(options.dataDir)
        : { port: options.port };
      return await validateEndpoint(candidate.port, options.dataDir);
    } catch (error) {
      lastError = error;
      await delay(300);
    }
  }
  throw new Error(`QoderWork CN CDP discovery failed for ${options.dataDir}: ${lastError?.message || "timed out"}`);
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
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: false,
    });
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
  const loadSvgDataUrl = async (name) => {
    const assetPath = path.join(root, "assets", name);
    const svg = await fs.readFile(assetPath, "utf8");
    if (!/<svg[\s>]/i.test(svg)) throw new Error(`Theme asset is not an SVG: ${assetPath}`);
    return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
  };
  const [css, template, heroArtDataUrl, taskArtDataUrl, accentArtDataUrl] = await Promise.all([
    fs.readFile(path.join(root, "assets", "qoder-dream-skin.css"), "utf8"),
    fs.readFile(path.join(root, "assets", "renderer-inject.js"), "utf8"),
    loadSvgDataUrl("abstract-hero.svg"),
    loadSvgDataUrl("abstract-task.svg"),
    loadSvgDataUrl("abstract-accent.svg"),
  ]);
  const payload = template
    .replace("__QODER_CSS_JSON__", JSON.stringify(css))
    .replace("__QODER_HERO_ART_JSON__", JSON.stringify(heroArtDataUrl))
    .replace("__QODER_TASK_ART_JSON__", JSON.stringify(taskArtDataUrl))
    .replace("__QODER_ACCENT_ART_JSON__", JSON.stringify(accentArtDataUrl));
  if (/__QODER_(?:CSS|HERO_ART|TASK_ART|ACCENT_ART)_JSON__/.test(payload)) {
    throw new Error("Renderer template placeholders were not replaced.");
  }
  return payload;
}

async function connectTarget(target) {
  return new CdpSession(target).open();
}

async function removeFromSession(session) {
  return session.evaluate(`(() => {
    window.__QODERWORK_CN_DREAM_SKIN_DISABLED__ = true;
    const state = window.__QODERWORK_CN_DREAM_SKIN_STATE__;
    if (state?.cleanup) return state.cleanup();
    document.documentElement?.classList.remove('qoderwork-cn-dream-skin');
    document.documentElement?.style.removeProperty('--qoder-dream-art');
    document.documentElement?.style.removeProperty('--qoder-dream-hero-art');
    document.documentElement?.style.removeProperty('--qoder-dream-task-art');
    document.getElementById('qoderwork-cn-dream-skin-style')?.remove();
    document.getElementById('qoderwork-cn-dream-hero')?.remove();
    document.getElementById('qoderwork-cn-dream-cards')?.remove();
    document.getElementById('qoderwork-cn-dream-chrome')?.remove();
    document.getElementById('qoderwork-cn-dream-task-backdrop')?.remove();
    document.documentElement?.style.removeProperty('--qoder-dream-polaroid-art');
    document.documentElement?.style.removeProperty('--qoder-dream-accent-art');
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
    const hero = document.getElementById('qoderwork-cn-dream-hero');
    const cards = document.getElementById('qoderwork-cn-dream-cards');
    const chrome = document.getElementById('qoderwork-cn-dream-chrome');
    const accentCard = chrome?.querySelector('.qoder-dream-accent-card');
    const taskBackdrop = document.getElementById('qoderwork-cn-dream-task-backdrop');
    const heading = [...document.querySelectorAll('h1.welcome-title')].find((node) => node.textContent?.includes('不止聊天'));
    const homePresent = Boolean(heading);
    const workdir = document.querySelector('[aria-label="选择工作目录"]');
    const editable = document.querySelector('.chat-input-editor-text[contenteditable="true"]');
    const composer = document.querySelector('.chat-input-primary-glow') || editable?.closest('.bg-bg-base.border');
    const mainSurface = document.querySelector('.agents-parchment-paper-surface');
    const taskPresent = Boolean(!homePresent && mainSurface && (visible(editable) || visible(composer)));
    const result = {
      installed: document.documentElement.classList.contains('qoderwork-cn-dream-skin'),
      version: window.__QODERWORK_CN_DREAM_SKIN_STATE__?.version || null,
      stylePresent: Boolean(document.getElementById('qoderwork-cn-dream-skin-style')),
      homePresent,
      hero: box(hero),
      heroPointerEvents: hero ? getComputedStyle(hero).pointerEvents : null,
      cards: cards ? cards.querySelectorAll('.qoder-dream-card').length : 0,
      chromePresent: Boolean(chrome),
      chromePointerEvents: chrome ? getComputedStyle(chrome).pointerEvents : null,
      accentCard: box(accentCard),
      sidebar: box(document.querySelector('.agents-sidebar')),
      mainSurface: box(mainSurface),
      composer: box(composer),
      editable: box(editable),
      workdir: box(workdir),
      workdirNativeButton: Boolean(workdir?.matches('button')),
      taskPresent,
      taskBackdrop: box(taskBackdrop),
      taskBackdropPointerEvents: taskBackdrop ? getComputedStyle(taskBackdrop).pointerEvents : null,
      taskBackdropParentIsMain: Boolean(taskBackdrop && taskBackdrop.parentElement === mainSurface),
      taskSurfaceClass: Boolean(mainSurface?.classList.contains('qoder-dream-task-surface')),
      viewport: { width: innerWidth, height: innerHeight },
      documentOverflow: {
        x: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        y: document.documentElement.scrollHeight > document.documentElement.clientHeight,
      },
    };
    result.pass = result.installed && result.stylePresent && Boolean(result.sidebar) &&
      Boolean(result.mainSurface) && Boolean(result.composer) && Boolean(result.editable) &&
      !result.documentOverflow.x && (!result.homePresent || (
        Boolean(result.hero) && result.heroPointerEvents === 'none' &&
        result.cards === 4 && result.chromePresent && result.chromePointerEvents === 'none' && Boolean(result.accentCard) &&
        Boolean(result.workdir) && result.workdirNativeButton
      )) && (!result.taskPresent || (
        Boolean(result.taskBackdrop) && result.taskBackdropPointerEvents === 'none' &&
        result.taskBackdropParentIsMain && result.taskSurfaceClass
      ));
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
  const viewport = await session.evaluate("({ width: innerWidth, height: innerHeight })");
  await session.send("Input.dispatchMouseEvent", {
    type: "mouseMoved", x: Math.round(viewport.width * 0.7), y: Math.round(viewport.height * 0.7), button: "none",
  });
  await delay(500);
  const result = await session.send("Page.captureScreenshot", {
    format: "png", fromSurface: true, captureBeyondViewport: false,
  });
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
        ? await session.evaluate("!document.documentElement.classList.contains('qoderwork-cn-dream-skin')")
        : (options.mode === "once" || options.reload)
          ? await waitForVerifiedSession(session, options.timeoutMs)
          : await verifySession(session);

      results.push({ targetId: target.id, title: target.title, url: target.url, result });
      if (options.screenshot && index === 0) await capture(session, options.screenshot);
    } finally {
      session.close();
    }
  }

  const output = {
    mode: options.mode,
    port: endpoint.port,
    dataDir: endpoint.dataDir,
    browser: endpoint.browser,
    targets: results,
  };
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
    try {
      endpoint = await discoverEndpoint(options, 2000);
    } catch (error) {
      console.error(`[qoder-dream-skin] ${new Date().toISOString()} ${error.message}`);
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
      if (!activeIds.has(id) || session.closed) {
        session.close();
        sessions.delete(id);
      }
    }

    for (const target of endpoint.targets) {
      if (sessions.has(target.id)) continue;
      try {
        const session = await connectTarget(target);
        session.on("Page.loadEventFired", () => {
          setTimeout(() => session.evaluate(payload).catch((error) => {
            console.error(`[qoder-dream-skin] reinject failed: ${error.message}`);
          }), 250);
        });
        await session.evaluate(payload);
        sessions.set(target.id, session);
        console.log(`[qoder-dream-skin] injected ${target.id} on 127.0.0.1:${endpoint.port}`);
      } catch (error) {
        console.error(`[qoder-dream-skin] inject failed for ${target.id}: ${error.message}`);
      }
    }
    await delay(900);
  }

  for (const session of sessions.values()) session.close();
}

const options = parseArgs(process.argv.slice(2));
if (options.mode === "discover") {
  const endpoint = await discoverEndpoint(options);
  console.log(JSON.stringify({
    port: endpoint.port,
    dataDir: endpoint.dataDir,
    browser: endpoint.browser,
    userAgent: endpoint.userAgent,
    targetCount: endpoint.targets.length,
  }, null, 2));
} else if (options.mode === "watch") {
  await runWatch(options);
} else {
  await runOneShot(options);
}
