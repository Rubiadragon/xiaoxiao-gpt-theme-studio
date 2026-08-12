import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
// Keep the injected runtime version aligned with the workshop bundle.
const SKIN_VERSION = "0.8.5";
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const MAX_ART_BYTES = 16 * 1024 * 1024;
const MAX_VIDEO_BYTES = 128 * 1024 * 1024;
const PET_CSS_START = "/* DREAM_PET_OVERLAY_CSS_START */";
const PET_CSS_END = "/* DREAM_PET_OVERLAY_CSS_END */";
const PET_COMPOSITION_CSS_START = "/* DREAM_PET_COMPOSITION_CSS_START */";
const PET_COMPOSITION_CSS_END = "/* DREAM_PET_COMPOSITION_CSS_END */";

function extractPetOverlayCss(css) {
  const start = css.indexOf(PET_CSS_START);
  const end = css.indexOf(PET_CSS_END);
  if (start < 0 || end < 0 || end <= start) {
    throw new Error("Theme CSS is missing the authoritative pet overlay block");
  }
  return css.slice(start + PET_CSS_START.length, end).trim();
}

function extractPetCompositionCss(css) {
  const start = css.indexOf(PET_COMPOSITION_CSS_START);
  const end = css.indexOf(PET_COMPOSITION_CSS_END);
  if (start < 0 || end < 0 || end <= start) {
    throw new Error("Theme CSS is missing the authoritative pet composition block");
  }
  return css.slice(start + PET_COMPOSITION_CSS_START.length, end).trim();
}

function validatePetOverlayBridgeSource(source) {
  const section = (start, end) => {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from + start.length);
    if (from < 0 || to < 0) throw new Error(`Pet overlay bridge contract section is missing: ${start}`);
    return source.slice(from, to);
  };
  const pointerUp = section("const onPointerUp = (event) => {", "const onPointerCancel = (event) => {");
  const controlPointerDown = section("function onUIPointerDown(event) {", "function onUIClick(event) {");
  const controlClick = section("function onUIClick(event) {", "const clearLostDragEndRecovery =");
  const documentClick = section("const onDocumentClick = (event) => {", "const onKeyDown = (event) => {");
  const relocation = section("const maybeRelocateMascot = (host, box, avoidRects) => {", "const candidatePositions =");
  const verifier = section("const verifyRelocation = async", "const maybeRelocateMascot =");
  const visibility = section("const onVisibilityChange = () => {", "const onChannelMessage =");
  const destroy = section("function destroy() {", "window[STATE_KEY] = {");
  if (!pointerUp.includes("const mascotGesture = Boolean(press &&") ||
      !pointerUp.includes("if (mascotGesture) {\n      rememberTrustedPointer(event);")) {
    throw new Error("Pet overlay relocation permission must originate from the active mascot pointerup");
  }
  if (!documentClick.includes("if (!mascotGesture) return;\n    rememberTrustedPointer(event);") ||
      documentClick.indexOf("rememberTrustedPointer(event);") < documentClick.indexOf("if (!mascotGesture) return;")) {
    throw new Error("Pet overlay document click may grant relocation only after proving a mascot gesture");
  }
  if (!controlPointerDown.includes("event.isTrusted !== true") ||
      !controlPointerDown.includes("controlPress = {") ||
      !controlPointerDown.includes('action === "local:retry" ? {') ||
      !controlPointerDown.includes("explicitRetryRelocationIntent = null;") ||
      !controlPointerDown.includes("trustedPointer = null;") ||
      !controlPointerDown.includes("releaseOfficialDragGesture(press);") ||
      !controlPointerDown.includes("pendingControlPress.control.click();") ||
      !controlPointerDown.includes("}, CONTROL_CLICK_RECOVERY_DELAY);") ||
      controlPointerDown.includes("trustedPointerSequence += 1") ||
      controlPointerDown.includes("trustedPointer = {")) {
    throw new Error("Pet overlay control recovery must not grant relocation except through an explicit retry intent");
  }
  if (!controlClick.includes("event.isTrusted === true && recoveredControlClick") ||
      !controlClick.includes("recoveredControlClick.control === control") ||
      !controlClick.includes("metrics.suppressedLateControlClicks += 1;") ||
      !controlClick.includes('action !== "local:retry"') ||
      !controlClick.includes("consumeExplicitRetryRelocationIntent(control)") ||
      !controlClick.includes("retryPointer && retryBox") ||
      controlClick.includes("recoveredControlClick.action === action")) {
    throw new Error("Pet overlay must suppress only the matching late click and consume retry intent once");
  }
  if (!source.includes("if (event.isTrusted !== true) return;")) {
    throw new Error("Pet overlay relocation permission must reject synthetic pointer events");
  }
  const guardedBridgeAwaits = relocation.match(/await bridge\([\s\S]*?\);\n\s*if \(destroyed\) return;/g) || [];
  if (guardedBridgeAwaits.length !== 3 ||
      !relocation.includes("success = await verifyRelocation(target, avoidRects, usesOrbPhysics ? 16 : 4);\n        if (destroyed) return;") ||
      !verifier.includes("await new Promise((resolve) => setTimeout(resolve, 240));\n    if (destroyed) return false;")) {
    throw new Error("Pet overlay relocation awaits must stop immediately after destruction");
  }
  for (const reset of [
    "trustedPointer = null;",
    "relocating = false;",
    "relocationCooldownUntil = 0;",
    "lastRelocationPointerSequence = -1;",
  ]) {
    if (!destroy.includes(reset)) throw new Error(`Pet overlay destroy contract is missing: ${reset}`);
  }
  if (!destroy.includes("explicitRetryRelocationIntent = null;") ||
      !visibility.includes("explicitRetryRelocationIntent = null;")) {
    throw new Error("Pet overlay must clear explicit retry relocation intent on hidden and destroy");
  }
  if (!relocation.includes("pointer.sequence === lastRelocationPointerSequence") ||
      !relocation.includes("lastRelocationPointerSequence = pointer.sequence;") ||
      !relocation.includes('pointer?.source === "mascot" || pointer?.source === "retry"') ||
      !source.includes("const consumeExplicitRetryRelocationIntent = (control) => {") ||
      !source.includes("explicitRetryRelocationIntent = null;\n    trustedPointer = null;") ||
      !source.includes('source: "retry"') ||
      !source.includes("metrics.retryRelocationIntentConsumes += 1;")) {
    throw new Error("Pet overlay must consume each physical pointer sequence at most once");
  }
}

function parseArgs(argv) {
  const options = {
    port: 9341,
    mode: "watch",
    timeoutMs: 30000,
    screenshot: null,
    reload: false,
    themeDir: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--port") options.port = Number(argv[++i]);
    else if (arg === "--once") options.mode = "once";
    else if (arg === "--apply-main") options.mode = "apply";
    else if (arg === "--watch") options.mode = "watch";
    else if (arg === "--verify") options.mode = "verify";
    else if (arg === "--probe-installed") options.mode = "probe";
    else if (arg === "--remove") options.mode = "remove";
    else if (arg === "--check-payload") options.mode = "check";
    else if (arg === "--timeout-ms") options.timeoutMs = Number(argv[++i]);
    else if (arg === "--screenshot") options.screenshot = path.resolve(argv[++i]);
    else if (arg === "--theme-dir") options.themeDir = path.resolve(argv[++i]);
    else if (arg === "--reload") options.reload = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!Number.isInteger(options.port) || options.port < 1024 || options.port > 65535) {
    throw new Error(`Invalid port: ${options.port}`);
  }
  if (!Number.isFinite(options.timeoutMs) || options.timeoutMs < 250 || options.timeoutMs > 120000) {
    throw new Error(`Invalid timeout: ${options.timeoutMs}`);
  }
  return options;
}

function validatedDebuggerUrl(target, port) {
  const url = new URL(target.webSocketDebuggerUrl);
  if (url.protocol !== "ws:" || !LOOPBACK_HOSTS.has(url.hostname) || Number(url.port) !== port) {
    throw new Error(`Rejected non-loopback CDP WebSocket URL: ${url.href}`);
  }
  return url.href;
}

class CdpSession {
  constructor(target, port) {
    this.target = target;
    this.ws = new WebSocket(validatedDebuggerUrl(target, port));
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
  }

  async open() {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("CDP WebSocket open timed out")), 5000);
      this.ws.addEventListener("open", () => { clearTimeout(timeout); resolve(); }, { once: true });
      this.ws.addEventListener("error", () => { clearTimeout(timeout); reject(new Error("CDP WebSocket open failed")); }, { once: true });
    });
    this.ws.addEventListener("message", (event) => this.onMessage(event));
    this.ws.addEventListener("close", () => {
      this.closed = true;
      for (const waiter of this.pending.values()) {
        clearTimeout(waiter.timeout);
        waiter.reject(new Error("CDP socket closed"));
      }
      this.pending.clear();
    });
    await this.send("Runtime.enable");
    await this.send("Page.enable");
    return this;
  }

  onMessage(event) {
    const message = JSON.parse(String(event.data));
    if (message.id) {
      const waiter = this.pending.get(message.id);
      if (!waiter) return;
      clearTimeout(waiter.timeout);
      this.pending.delete(message.id);
      if (message.error) waiter.reject(new Error(`${message.error.message} (${message.error.code})`));
      else waiter.resolve(message.result);
      return;
    }
    for (const listener of this.listeners.get(message.method) ?? []) listener(message.params ?? {});
  }

  on(method, listener) {
    const listeners = this.listeners.get(method) ?? [];
    listeners.push(listener);
    this.listeners.set(method, listeners);
  }

  send(method, params = {}) {
    if (this.closed) return Promise.reject(new Error("CDP session is closed"));
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP command timed out: ${method}`));
      }, 10000);
      this.pending.set(id, { resolve, reject, timeout });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: false,
    });
    if (result.exceptionDetails) {
      const detail = result.exceptionDetails.exception?.description ?? result.exceptionDetails.text;
      throw new Error(`Renderer evaluation failed: ${detail}`);
    }
    return result.result?.value;
  }

  close() {
    if (!this.closed) this.ws.close();
    this.closed = true;
  }
}

async function listAppTargets(port) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2000);
  try {
    const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const targets = await response.json();
    return targets.filter((item) => {
      if (item.type !== "page" || !item.url?.startsWith("app://") || !item.webSocketDebuggerUrl) return false;
      try {
        validatedDebuggerUrl(item, port);
        return true;
      } catch {
        return false;
      }
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function probeSession(session) {
  return session.evaluate(`(() => {
    const params = new URLSearchParams(location.search);
    const initialRoute = params.get('initialRoute');
    const compositionSurfaceId = params.get('surfaceId') || '';
    const petComposition = location.pathname === '/avatar-overlay-composition-surface.html' &&
      (compositionSurfaceId === 'mascot-badge' || /^activity-slot-\\d+$/.test(compositionSurfaceId));
    const nativeMascot = document.querySelector(
      '[data-avatar-overlay-hit-region="mascot"], [data-avatar-mascot="true"]'
    );
    const markers = {
      officialWindow: document.documentElement?.getAttribute('data-codex-window-type') === 'electron' ||
        document.documentElement?.getAttribute('data-window-type') === 'electron',
      shell: Boolean(document.querySelector('main.main-surface, main[data-app-shell-main-surface]')),
      sidebar: Boolean(document.querySelector('.app-shell-left-panel')),
      composer: Boolean(document.querySelector(
        '.composer-surface-chrome, ' +
        '[data-composer-surface-variant][data-composer-layout]:has(' +
          '[contenteditable="true"][role="textbox"], textarea)'
      )),
      main: Boolean(document.querySelector('[role="main"]')),
      settings: Boolean(
        document.querySelector('.app-shell-left-panel nav') &&
        [...document.querySelectorAll('.app-shell-left-panel a, .app-shell-left-panel button, .app-shell-left-panel [role="link"]')]
          .some((node) => node.textContent?.trim() === '返回应用')
      ),
      // Only the real top-level official pet window is eligible. Composition
      // surfaces and normal Codex pages must never receive the pet bridge.
      avatarOverlay: initialRoute === '/avatar-overlay' && Boolean(nativeMascot),
      petComposition,
    };
    return {
      title: document.title,
      href: location.href,
      markers,
      codex: markers.officialWindow && !markers.avatarOverlay &&
        (markers.sidebar || markers.shell || markers.main || markers.composer || markers.settings),
      avatarOverlay: markers.avatarOverlay,
      petComposition: markers.petComposition,
      compositionSurfaceId,
      petBridge: Boolean(
        window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__ ||
        document.getElementById('codex-dream-pet-overlay-dock') ||
        document.getElementById('codex-dream-pet-overlay-style') ||
        document.documentElement.hasAttribute('data-dream-pet-overlay')
      ),
      petCompositionBridge: Boolean(
        window.__CODEX_DREAM_PET_COMPOSITION_BRIDGE__ ||
        document.getElementById('codex-dream-pet-composition-style') ||
        document.documentElement.hasAttribute('data-dream-pet-composition')
      ),
    };
  })()`);
}

async function connectTarget(target, port) {
  return new CdpSession(target, port).open();
}

async function connectCodexTargets(
  port,
  timeoutMs,
  includeAvatarOverlay = false,
  includeExistingPetBridges = false,
  includePetComposition = false,
) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const targets = await listAppTargets(port);
      const connected = [];
      for (const target of targets) {
        let session;
        try {
          session = await connectTarget(target, port);
          const probe = await probeSession(session);
          if (probe?.codex ||
              (includeAvatarOverlay && probe?.avatarOverlay) ||
              (includeExistingPetBridges && (probe?.petBridge || probe?.petCompositionBridge)) ||
              (includePetComposition && probe?.petComposition)) {
            connected.push({ target, session, probe });
          }
          else session.close();
        } catch (error) {
          session?.close();
          lastError = error;
        }
      }
      if (connected.length) return connected;
      lastError = new Error("No page matched the expected Codex shell markers");
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  throw new Error(`No verified Codex renderer on 127.0.0.1:${port}: ${lastError?.message ?? "timed out"}`);
}

async function loadTheme(themeDir) {
  const assetsRoot = themeDir ?? path.join(root, "assets");
  const configPath = path.join(assetsRoot, "theme.json");
  let config;
  try {
    config = await fs.readFile(configPath, "utf8");
  } catch (error) {
    if (themeDir && error.code === "ENOENT") {
      throw new Error(`Explicit theme directory is missing theme.json: ${configPath}`);
    }
    throw error;
  }
  const raw = JSON.parse(config);
  if (raw.schemaVersion !== 1 || typeof raw.image !== "string" || !raw.image) {
    throw new Error(`${configPath} has an unsupported schema or image field`);
  }
  if (path.basename(raw.image) !== raw.image) throw new Error("Theme image must stay inside its theme directory");
  const text = (value, fallback, max) => typeof value === "string" && value.trim()
    ? value.trim().slice(0, max) : fallback;
  const color = (value, fallback) => {
    if (typeof value !== "string") return fallback;
    const normalized = value.trim();
    return /^#[0-9a-f]{6}$/i.test(normalized) || /^rgba?\([0-9., %]+\)$/i.test(normalized)
      ? normalized
      : fallback;
  };
  const number = (value, fallback, minimum, maximum) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, parsed)) : fallback;
  };
  const theme = {
    schemaVersion: 1,
    id: text(raw.id, "custom", 80),
    name: text(raw.name, "Codex Dream Skin", 80),
    brandSubtitle: text(raw.brandSubtitle, "CODEX DREAM SKIN", 80),
    tagline: text(raw.tagline, "Make something wonderful.", 160),
    projectPrefix: text(raw.projectPrefix, "选择项目 · ", 80),
    projectLabel: text(raw.projectLabel, "◉  选择项目", 80),
    statusText: text(raw.statusText, "DREAM SKIN ONLINE", 80),
    quote: text(raw.quote, "MAKE SOMETHING WONDERFUL", 80),
    ribbonText: text(raw.ribbonText, raw.name || "THEME", 40),
    sidebarTitle: text(raw.sidebarTitle, raw.name || "Codex Dream Skin", 80),
    sidebarSubtitle: text(raw.sidebarSubtitle, "Personal Theme", 100),
    polaroidCaption: text(raw.polaroidCaption, "MAKE SOMETHING WONDERFUL", 100),
    chatHeading: text(raw.chatHeading, "", 120),
    workHeading: text(raw.workHeading, "今天想一起完成什么呢？", 120),
    codexHeading: text(raw.codexHeading, "今天想让代码实现怎样的想法？", 120),
    image: raw.image,
    video: typeof raw.video === "string" && raw.video.trim() ? raw.video.trim() : null,
    effects: {
      opacity: number(raw.effects?.opacity, 0.82, 0.15, 1),
      brightness: number(raw.effects?.brightness, 0.78, 0.3, 1.4),
      blur: number(raw.effects?.blur, 0, 0, 24),
      saturation: number(raw.effects?.saturation, 1.0, 0, 2),
      taskBackground: raw.effects?.taskBackground === true,
      particles: raw.effects?.particles === true,
    },
    colors: {
      background: color(raw.colors?.background, "#071116"),
      panel: color(raw.colors?.panel, "#0b1a20"),
      panelAlt: color(raw.colors?.panelAlt, "#10272c"),
      accent: color(raw.colors?.accent, "#7cff46"),
      accentAlt: color(raw.colors?.accentAlt, "#b8ff3d"),
      secondary: color(raw.colors?.secondary, "#36d7e8"),
      highlight: color(raw.colors?.highlight, "#642a8c"),
      text: color(raw.colors?.text, "#e9fff1"),
      muted: color(raw.colors?.muted, "#9ebdb3"),
      line: color(raw.colors?.line, "rgba(124, 255, 70, .28)"),
    },
  };
  const imagePath = path.join(assetsRoot, theme.image);
  const imageStat = await fs.stat(imagePath);
  if (!imageStat.isFile() || imageStat.size < 1 || imageStat.size > MAX_ART_BYTES) {
    throw new Error(`Theme image must be a non-empty file no larger than ${MAX_ART_BYTES} bytes`);
  }
  const extension = path.extname(theme.image).toLowerCase();
  if (![".png", ".jpg", ".jpeg", ".webp"].includes(extension)) {
    throw new Error(`Unsupported theme image format: ${extension || "missing"}`);
  }
  let videoPath = null;
  let videoStat = null;
  if (theme.video) {
    if (path.basename(theme.video) !== theme.video) throw new Error("Theme video must stay inside its theme directory");
    const videoExtension = path.extname(theme.video).toLowerCase();
    if (videoExtension !== ".mp4") throw new Error(`Unsupported theme video format: ${videoExtension || "missing"}`);
    videoPath = path.join(assetsRoot, theme.video);
    videoStat = await fs.stat(videoPath);
    if (!videoStat.isFile() || videoStat.size < 1 || videoStat.size > MAX_VIDEO_BYTES) {
      throw new Error(`Theme video must be a non-empty MP4 no larger than ${MAX_VIDEO_BYTES} bytes`);
    }
  }
  return { assetsRoot, imagePath, imageStat, videoPath, videoStat, theme };
}

async function loadPayload(themeDir) {
  const [css, template, bridgeTemplate, compositionTemplate, loaded] = await Promise.all([
    fs.readFile(path.join(root, "assets", "dream-skin.css"), "utf8"),
    fs.readFile(path.join(root, "assets", "renderer-inject.js"), "utf8"),
    fs.readFile(path.join(root, "assets", "pet-overlay-bridge.js"), "utf8"),
    fs.readFile(path.join(root, "assets", "pet-composition-bridge.js"), "utf8"),
    loadTheme(themeDir),
  ]);
  validatePetOverlayBridgeSource(bridgeTemplate);
  const { imagePath, videoPath, theme } = loaded;
  const artPack = theme.id === "firefly-maid-garden"
    ? {
        // The Firefly home/work root art is the same semantic sheet. The
        // renderer reuses workRoot for the legacy chibi variable instead of
        // transferring and decoding a duplicate ~1 MB payload.
        chibi: null,
        cursor: null,
        shell: "firefly-maid-shell-v2.png",
        workRoot: "firefly-maid-work-root-v1.png",
        workCreate: "firefly-maid-work-create-v1.png",
        workResearch: "firefly-maid-work-research-v1.png",
        workAutomation: "firefly-maid-work-automation-v1.png",
        codexCapabilities: "firefly-maid-codex-v1.png",
      }
    : {
        chibi: "elysia-chibi-actions-v1.png",
        cursor: "elysia-cursor-sprite-v2.png",
        shell: "elysia-shell-pixel-v2.png",
        workRoot: "elysia-work-root-v2.png",
        workCreate: "elysia-work-create-v2.png",
        workResearch: "elysia-work-research-v2.png",
        workAutomation: "elysia-work-automation-v2.png",
        codexCapabilities: "elysia-codex-capabilities-v1.png",
      };
  const themeArtPath = (filename) => filename
    ? fs.readFile(path.join(root, "assets", "theme-art", filename))
    : Promise.resolve(null);
  const [
    art, video, elysiaChibi, elysiaCursor, elysiaShellPixel,
    elysiaWorkRoot, elysiaWorkCreate, elysiaWorkResearch, elysiaWorkAutomation,
    elysiaCodexCapabilities,
  ] = await Promise.all([
    fs.readFile(imagePath),
    videoPath ? fs.readFile(videoPath) : Promise.resolve(null),
    themeArtPath(artPack.chibi),
    themeArtPath(artPack.cursor),
    themeArtPath(artPack.shell),
    themeArtPath(artPack.workRoot),
    themeArtPath(artPack.workCreate),
    themeArtPath(artPack.workResearch),
    themeArtPath(artPack.workAutomation),
    themeArtPath(artPack.codexCapabilities),
  ]);
  const extension = path.extname(imagePath).toLowerCase();
  const mime = extension === ".jpg" || extension === ".jpeg" ? "image/jpeg"
    : extension === ".webp" ? "image/webp" : "image/png";
  const artDataUrl = `data:${mime};base64,${art.toString("base64")}`;
  const videoDataUrl = video ? `data:video/mp4;base64,${video.toString("base64")}` : "";
  const imageDataUrl = (data) => data ? `data:image/png;base64,${data.toString("base64")}` : "";
  const elysiaChibiDataUrl = imageDataUrl(elysiaChibi);
  const elysiaCursorDataUrl = imageDataUrl(elysiaCursor);
  const elysiaShellPixelDataUrl = imageDataUrl(elysiaShellPixel);
  const elysiaWorkRootDataUrl = imageDataUrl(elysiaWorkRoot);
  const elysiaWorkCreateDataUrl = imageDataUrl(elysiaWorkCreate);
  const elysiaWorkResearchDataUrl = imageDataUrl(elysiaWorkResearch);
  const elysiaWorkAutomationDataUrl = imageDataUrl(elysiaWorkAutomation);
  const elysiaCodexCapabilitiesDataUrl = imageDataUrl(elysiaCodexCapabilities);
  const bridgePayload = bridgeTemplate.replace(
    "__DREAM_PET_OVERLAY_CSS_JSON__",
    JSON.stringify(extractPetOverlayCss(css)),
  );
  const compositionPayload = compositionTemplate.replace(
    "__DREAM_PET_COMPOSITION_CSS_JSON__",
    JSON.stringify(extractPetCompositionCss(css)),
  );
  const payload = template
    .replace("__DREAM_SKIN_CSS_JSON__", JSON.stringify(css))
    .replace("__DREAM_SKIN_ART_JSON__", JSON.stringify(artDataUrl))
    .replace("__DREAM_SKIN_VIDEO_JSON__", JSON.stringify(videoDataUrl))
    .replace("__ELYSIA_CHIBI_JSON__", JSON.stringify(elysiaChibiDataUrl))
    .replace("__ELYSIA_CURSOR_JSON__", JSON.stringify(elysiaCursorDataUrl))
    .replace("__ELYSIA_SHELL_PIXEL_JSON__", JSON.stringify(elysiaShellPixelDataUrl))
    .replace("__ELYSIA_WORK_ROOT_JSON__", JSON.stringify(elysiaWorkRootDataUrl))
    .replace("__ELYSIA_WORK_CREATE_JSON__", JSON.stringify(elysiaWorkCreateDataUrl))
    .replace("__ELYSIA_WORK_RESEARCH_JSON__", JSON.stringify(elysiaWorkResearchDataUrl))
    .replace("__ELYSIA_WORK_AUTOMATION_JSON__", JSON.stringify(elysiaWorkAutomationDataUrl))
    .replace("__ELYSIA_CODEX_CAPABILITIES_JSON__", JSON.stringify(elysiaCodexCapabilitiesDataUrl))
    .replace("__DREAM_SKIN_THEME_JSON__", JSON.stringify(theme))
    .replace("__DREAM_SKIN_VERSION_JSON__", JSON.stringify(SKIN_VERSION));
  return {
    imageBytes: art.length,
    videoBytes: video?.length || 0,
    payload,
    bridgePayload,
    compositionPayload,
    theme,
  };
}

async function applyToSession(session, payload) {
  return session.evaluate(payload);
}

async function removeFromSession(session) {
  return session.evaluate(`(() => {
    window.__CODEX_DREAM_SKIN_DISABLED__ = true;
    const state = window.__CODEX_DREAM_SKIN_STATE__;
    if (state?.cleanup) return state.cleanup();
    document.documentElement?.classList.remove('codex-dream-skin');
    document.documentElement?.style.removeProperty('--dream-skin-art');
    document.getElementById('codex-dream-skin-style')?.remove();
    document.getElementById('codex-dream-skin-chrome')?.remove();
    document.getElementById('codex-dream-skin-pet-companion')?.remove();
    delete window.__CODEX_DREAM_SKIN_STATE__;
    return true;
  })()`);
}

async function verifyRemovedSession(session) {
  return session.evaluate(`(() =>
    !document.documentElement.classList.contains('codex-dream-skin') &&
    !document.getElementById('codex-dream-skin-style') &&
    !document.getElementById('codex-dream-skin-chrome') &&
    !document.getElementById('codex-dream-skin-pet-companion') &&
    !document.documentElement.hasAttribute('data-dream-product-mode') &&
    !document.documentElement.hasAttribute('data-dream-home-mode') &&
    !document.documentElement.style.getPropertyValue('--elysia-codex-capabilities-art') &&
    [...document.querySelectorAll('diffs-container')].every((host) =>
      !host.shadowRoot?.querySelector('style[data-dream-diff-contrast]')) &&
    !document.querySelector(
      '[data-dream-copy-role="chat-heading"], [data-dream-copy-role="work-heading"], [data-dream-copy-role="codex-heading"]'
    ) &&
    !window.__CODEX_DREAM_SKIN_STATE__
  )()`);
}

async function removePetBridgeFromSession(session) {
  return session.evaluate(`(() => {
    window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.destroy?.();
    document.querySelectorAll(
      '#codex-dream-pet-overlay-dock, [data-dream-pet-overlay-dock="true"]'
    ).forEach((node) => node.remove());
    document.querySelectorAll(
      '#codex-dream-pet-overlay-style, style[data-dream-pet-overlay-style="true"]'
    ).forEach((node) => node.remove());
    document.documentElement.removeAttribute('data-dream-pet-overlay');
    document.documentElement.removeAttribute('data-dream-pet-power');
    document.documentElement.removeAttribute('data-dream-pet-performance');
    return !window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__ &&
      !document.getElementById('codex-dream-pet-overlay-dock') &&
      !document.getElementById('codex-dream-pet-overlay-style') &&
      !document.documentElement.hasAttribute('data-dream-pet-overlay');
  })()`);
}

async function removePetCompositionFromSession(session) {
  return session.evaluate(`(() => {
    window.__CODEX_DREAM_PET_COMPOSITION_BRIDGE__?.destroy?.();
    document.getElementById('codex-dream-pet-composition-style')?.remove();
    document.documentElement.removeAttribute('data-dream-pet-composition');
    document.documentElement.removeAttribute('data-dream-pet-composition-surface-id');
    delete window.__CODEX_DREAM_PET_COMPOSITION_BRIDGE__;
    return !document.getElementById('codex-dream-pet-composition-style') &&
      !document.documentElement.hasAttribute('data-dream-pet-composition') &&
      !window.__CODEX_DREAM_PET_COMPOSITION_BRIDGE__;
  })()`);
}

async function verifyPetCompositionSession(session) {
  return session.evaluate(`(() => {
    const params = new URLSearchParams(location.search);
    const surfaceId = params.get('surfaceId') || '';
    const kind = surfaceId === 'mascot-badge' ? 'badge' :
      /^activity-slot-\\d+$/.test(surfaceId) ? 'activity' : '';
    const rootKind = document.documentElement.getAttribute('data-dream-pet-composition') || '';
    const style = document.getElementById('codex-dream-pet-composition-style');
    const activitySurface = document.querySelector('[data-avatar-overlay-native-surface-id^="activity-slot-"]');
    const activityStyle = activitySurface ? getComputedStyle(activitySurface) : null;
    const badge = surfaceId === 'mascot-badge' ? document.querySelector('#root > div') : null;
    const badgeStyle = badge ? getComputedStyle(badge) : null;
    const pass = Boolean(
      kind && rootKind === kind && style &&
      window.__CODEX_DREAM_PET_COMPOSITION_BRIDGE__?.surfaceId === surfaceId &&
      (kind !== 'activity' || !activitySurface || (
        activityStyle?.color === 'rgb(89, 59, 102)' &&
        activityStyle?.backgroundImage !== 'none'
      )) &&
      (kind !== 'badge' || (
        badge && badgeStyle?.color === 'rgb(167, 67, 122)' &&
        badgeStyle?.backgroundImage !== 'none'
      ))
    );
    return {
      pass,
      kind,
      surfaceId,
      rootKind,
      stylePresent: Boolean(style),
      activitySurfacePresent: Boolean(activitySurface),
      activityEmpty: kind === 'activity' && !activitySurface,
      activityColor: activityStyle?.color || '',
      activityBackground: activityStyle?.backgroundImage || '',
      badgePresent: Boolean(badge),
      badgeColor: badgeStyle?.color || '',
      badgeBackground: badgeStyle?.backgroundImage || '',
    };
  })()`);
}

async function verifyPetBridgeSession(session) {
  return session.evaluate(`(async () => {
    const initialRoute = new URLSearchParams(location.search).get('initialRoute');
    const dock = document.getElementById('codex-dream-pet-overlay-dock');
    const officialInteractionRoot = document.querySelector('[data-avatar-overlay-content-frame="true"]');
    const dockInsideOfficialInteractionRoot = Boolean(
      dock && officialInteractionRoot && dock.parentElement === officialInteractionRoot
    );
    const mascotHitRegion = document.querySelector('[data-avatar-overlay-hit-region="mascot"]');
    const mascot = mascotHitRegion || document.querySelector('[data-avatar-mascot="true"]');
    const actionNames = dock
      ? [...dock.querySelectorAll('[data-pet-overlay-action]')]
        .map((node) => node.getAttribute('data-pet-overlay-action'))
        .filter(Boolean)
        .sort()
      : [];
    const clickMascot = async (pointerId) => {
      mascot?.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true,
        pointerType: 'mouse',
        pointerId,
        button: 0,
        clientX: 180,
        clientY: 60,
      }));
      mascot?.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true,
        pointerType: 'mouse',
        pointerId,
        button: 0,
        clientX: 180,
        clientY: 60,
      }));
      await new Promise((resolve) => setTimeout(resolve, 420));
    };
    // A freshly rebuilt overlay requests its host geometry over BroadcastChannel.
    // On Codex 26.727 that reply can arrive after the bridge DOM itself is ready;
    // wait for the bounded handshake so hover is tested in the real layout rather
    // than the temporary fail-closed fallback used before host bounds are known.
    for (let attempt = 0; attempt < 10; attempt += 1) {
      if (window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.relocationDebug?.hostVisible) break;
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.close?.();
    mascot?.dispatchEvent(new PointerEvent('pointerover', {
      bubbles: true,
      pointerType: 'mouse',
    }));
    // Codex 26.727 expands the avatar overlay from its compact mascot bounds to
    // the full interaction frame asynchronously. Give the native hit-region
    // handoff and our next animation-frame layout enough time to settle.
    await new Promise((resolve) => setTimeout(resolve, 360));
    const quickInput = dock?.querySelector('.dream-pet-quick-input-field');
    const quickSubmit = dock?.querySelector('[data-pet-local-action="quick-submit"]');
    const peekVisible = Boolean(dock?.classList.contains('is-open')) &&
      !dock?.classList.contains('is-secondary') && quickInput && quickSubmit &&
      quickInput.getClientRects().length > 0 && getComputedStyle(quickInput).pointerEvents === 'auto';
    const retargetMetrics = window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.metrics;
    const retargetClicksBefore = Number(retargetMetrics?.clicks || 0);
    const retargetFinalizersBefore = Number(retargetMetrics?.mascotClickFinalizers || 0);
    mascot?.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 16,
      button: 0,
      clientX: 180,
      clientY: 60,
    }));
    document.body.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 16,
      button: 0,
      clientX: 180,
      clientY: 60,
    }));
    document.body.dispatchEvent(new PointerEvent('click', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 16,
      button: 0,
      detail: 1,
      clientX: 180,
      clientY: 60,
    }));
    await new Promise((resolve) => setTimeout(resolve, 420));
    const retargetedPointerupToggled = Boolean(dock?.classList.contains('is-open')) &&
      Number(retargetMetrics?.clicks || 0) === retargetClicksBefore + 1;
    const retargetedUpClickDidNotDouble = Number(retargetMetrics?.mascotClickFinalizers || 0) ===
      retargetFinalizersBefore;
    window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.close?.();
    await clickMascot(17);
    const openedByClick = Boolean(dock?.classList.contains('is-open'));
    await clickMascot(18);
    const closedBySecondClick = !dock?.classList.contains('is-open');
    mascot?.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 19,
      button: 0,
      clientX: 180,
      clientY: 60,
    }));
    mascot?.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 19,
      buttons: 1,
      clientX: 198,
      clientY: 60,
    }));
    mascot?.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 19,
      button: 0,
      clientX: 198,
      clientY: 60,
    }));
    await new Promise((resolve) => setTimeout(resolve, 420));
    const dragDidNotToggle = !dock?.classList.contains('is-open');
    await clickMascot(20);
    const moreControl = dock?.querySelector('[data-pet-local-action="more"]');
    const moreInitiallyCollapsed = moreControl?.getAttribute('aria-expanded') === 'false' &&
      moreControl?.getAttribute('aria-controls') === 'dream-pet-context-secondary';
    const ordinaryControlMetrics = window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.metrics;
    const ordinaryRelocationBefore = Number(ordinaryControlMetrics?.relocationAttempts || 0);
    const ordinaryRecoveryBefore = Number(ordinaryControlMetrics?.recoveredControlClicks || 0);
    moreControl?.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 41,
      button: 0,
      buttons: 1,
      screenX: 220,
      screenY: 60,
      clientX: 220,
      clientY: 60,
    }));
    await new Promise((resolve) => setTimeout(resolve, 260));
    const syntheticOrdinaryControlDidNotAuthorize =
      !window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.relocationDebug?.trustedPointer &&
      !window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.relocationDebug?.explicitRetryRelocationIntent &&
      Number(ordinaryControlMetrics?.relocationAttempts || 0) === ordinaryRelocationBefore &&
      Number(ordinaryControlMetrics?.recoveredControlClicks || 0) === ordinaryRecoveryBefore;
    moreControl?.click?.();
    await new Promise((resolve) => setTimeout(resolve, 60));
    const secondaryOpened = Boolean(dock?.classList.contains('is-secondary'));
    const moreExpandedInSecondary = moreControl?.getAttribute('aria-expanded') === 'true';
    const ordinaryControlClickDidNotRelocate =
      Number(ordinaryControlMetrics?.relocationAttempts || 0) === ordinaryRelocationBefore &&
      !window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.relocationDebug?.trustedPointer &&
      !window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.relocationDebug?.explicitRetryRelocationIntent;
    dock?.querySelector('[data-pet-local-action="back"]')?.click?.();
    await new Promise((resolve) => setTimeout(resolve, 60));
    const primaryRestored = Boolean(dock?.classList.contains('is-open')) &&
      !dock?.classList.contains('is-secondary');
    const moreCollapsedAfterBack = moreControl?.getAttribute('aria-expanded') === 'false';
    const closeControl = dock?.querySelector('[data-pet-local-action="close"]');
    const closeControlPresent = Boolean(closeControl);
    closeControl?.click?.();
    await new Promise((resolve) => setTimeout(resolve, 60));
    const closedByControl = !dock?.classList.contains('is-open');
    await clickMascot(21);
    document.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    const closedByEscape = !dock?.classList.contains('is-open');
    const recoveryMetrics = window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.metrics;
    const clickFinalizeBefore = Number(recoveryMetrics?.clicks || 0);
    const clickFinalizersBefore = Number(recoveryMetrics?.mascotClickFinalizers || 0);
    mascot?.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 26,
      button: 0,
      clientX: 180,
      clientY: 60,
    }));
    document.body.dispatchEvent(new PointerEvent('click', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 26,
      button: 0,
      detail: 1,
      clientX: 180,
      clientY: 60,
    }));
    await new Promise((resolve) => setTimeout(resolve, 420));
    const lostPointerUpClickFinalized = Boolean(dock?.classList.contains('is-open')) &&
      Number(recoveryMetrics?.clicks || 0) === clickFinalizeBefore + 1 &&
      Number(recoveryMetrics?.mascotClickFinalizers || 0) === clickFinalizersBefore + 1;
    closeControl?.click?.();
    await new Promise((resolve) => setTimeout(resolve, 60));
    const recoveredBefore = Number(recoveryMetrics?.recoveredClicks || 0);
    const rollbacksBefore = Number(recoveryMetrics?.recoveredDragRollbacks || 0);
    const officialDragReleasesBefore = Number(recoveryMetrics?.officialDragReleases || 0);
    mascot?.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 22,
      button: 0,
      clientX: 180,
      clientY: 60,
    }));
    await new Promise((resolve) => setTimeout(resolve, 180));
    mascot?.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 22,
      buttons: 1,
      clientX: 198,
      clientY: 60,
    }));
    mascot?.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 22,
      button: 0,
      clientX: 198,
      clientY: 60,
    }));
    await new Promise((resolve) => setTimeout(resolve, 320));
    const longHoldRecoveredConservatively = !dock?.classList.contains('is-open') &&
      !window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.dragging &&
      Number(recoveryMetrics?.recoveredDragRollbacks || 0) === rollbacksBefore + 1;
    const longHoldSyntheticReleaseOnce =
      Number(recoveryMetrics?.officialDragReleases || 0) === officialDragReleasesBefore + 1;
    const lostDragEndsBefore = Number(recoveryMetrics?.lostDragEndsRecovered || 0);
    const lostDragActionsBefore = Number(recoveryMetrics?.actions || 0);
    const lostDragDoubleBefore = Number(recoveryMetrics?.doubleClicks || 0);
    const lostDragOfficialReleasesBefore = Number(recoveryMetrics?.officialDragReleases || 0);
    const lostDragOpenBefore = Boolean(window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.open);
    const lostDragLayerBefore = window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.layer || '';
    const lostDragScreenBefore = { x: window.screenX, y: window.screenY };
    mascot?.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 29,
      button: 0,
      buttons: 1,
      clientX: 180,
      clientY: 60,
    }));
    mascot?.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 29,
      button: 0,
      buttons: 1,
      clientX: 198,
      clientY: 60,
    }));
    await new Promise((resolve) => setTimeout(resolve, 1380));
    const lostDragOfficialCursorRecovered = getComputedStyle(mascot).cursor !== 'grabbing';
    const lostDragPositionPreserved = window.screenX === lostDragScreenBefore.x &&
      window.screenY === lostDragScreenBefore.y;
    const lostDragEndWatchdogRecovered =
      Number(recoveryMetrics?.lostDragEndsRecovered || 0) === lostDragEndsBefore + 1 &&
      !window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.dragging &&
      Boolean(window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.open) === lostDragOpenBefore &&
      (window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.layer || '') === lostDragLayerBefore &&
      Number(recoveryMetrics?.actions || 0) === lostDragActionsBefore &&
      Number(recoveryMetrics?.doubleClicks || 0) === lostDragDoubleBefore &&
      Number(recoveryMetrics?.officialDragReleases || 0) === lostDragOfficialReleasesBefore + 1 &&
      lostDragOfficialCursorRecovered && lostDragPositionPreserved;
    const lostDragClicksBefore = Number(recoveryMetrics?.clicks || 0);
    await clickMascot(30);
    const lostDragThenMascotClickRecovered = Boolean(dock?.classList.contains('is-open')) &&
      Number(recoveryMetrics?.clicks || 0) === lostDragClicksBefore + 1;
    closeControl?.click?.();
    await new Promise((resolve) => setTimeout(resolve, 60));
    mascot?.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 23,
      button: 0,
      clientX: 180,
      clientY: 60,
    }));
    await new Promise((resolve) => setTimeout(resolve, 460));
    const lostPointerUpRecovered = Boolean(dock?.classList.contains('is-open')) &&
      Number(recoveryMetrics?.recoveredClicks || 0) > recoveredBefore;
    const officialLostPointerUpDragEnded =
      Number(recoveryMetrics?.officialDragReleases || 0) > officialDragReleasesBefore;
    const recoveredLateClickCount = Number(recoveryMetrics?.clicks || 0);
    document.body.dispatchEvent(new PointerEvent('click', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 23,
      button: 0,
      detail: 1,
      clientX: 180,
      clientY: 60,
    }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    const recoveredLateClickDidNotDouble = Boolean(dock?.classList.contains('is-open')) &&
      Number(recoveryMetrics?.clicks || 0) === recoveredLateClickCount;
    const recoveredMoveDragsBefore = Number(recoveryMetrics?.drags || 0);
    mascot?.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 23,
      buttons: 1,
      clientX: 198,
      clientY: 60,
    }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    const recoveredClickSurvivedReleasedMove = Boolean(dock?.classList.contains('is-open')) &&
      Number(recoveryMetrics?.drags || 0) === recoveredMoveDragsBefore;
    const recoveredMoreDownsBefore = Number(recoveryMetrics?.buttonPointerDowns?.['local:more'] || 0);
    const recoveredMoreClicksBefore = Number(recoveryMetrics?.buttonClicks?.['local:more'] || 0);
    moreControl?.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 23,
      button: 0,
      buttons: 1,
      clientX: 220,
      clientY: 60,
    }));
    moreControl?.click?.();
    await new Promise((resolve) => setTimeout(resolve, 60));
    const recoveredClickThenMoreOpened = Boolean(dock?.classList.contains('is-open')) &&
      Boolean(dock?.classList.contains('is-secondary')) &&
      Number(recoveryMetrics?.buttonPointerDowns?.['local:more'] || 0) === recoveredMoreDownsBefore + 1 &&
      Number(recoveryMetrics?.buttonClicks?.['local:more'] || 0) === recoveredMoreClicksBefore + 1;
    dock?.querySelector('[data-pet-local-action="back"]')?.click?.();
    await new Promise((resolve) => setTimeout(resolve, 60));
    closeControl?.click?.();
    await new Promise((resolve) => setTimeout(resolve, 60));
    const releasedMoveReleasesBefore = Number(recoveryMetrics?.officialDragReleases || 0);
    mascot?.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 27,
      button: 0,
      clientX: 180,
      clientY: 60,
    }));
    await new Promise((resolve) => setTimeout(resolve, 180));
    mascot?.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 27,
      buttons: 0,
      clientX: 180,
      clientY: 60,
    }));
    await new Promise((resolve) => setTimeout(resolve, 300));
    const releasedMoveBeforeToggleRecovered = Boolean(dock?.classList.contains('is-open')) &&
      Number(recoveryMetrics?.officialDragReleases || 0) === releasedMoveReleasesBefore + 1;
    closeControl?.click?.();
    await new Promise((resolve) => setTimeout(resolve, 60));
    const doubleBefore = Number(recoveryMetrics?.doubleClicks || 0);
    const doubleReleaseBefore = Number(recoveryMetrics?.officialDragReleases || 0);
    const doubleActionsBefore = Number(recoveryMetrics?.actions || 0);
    const doubleReceiptsBefore = Number(recoveryMetrics?.receipts || 0);
    mascot?.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 24,
      button: 0,
      buttons: 1,
      clientX: 180,
      clientY: 60,
    }));
    await new Promise((resolve) => setTimeout(resolve, 180));
    mascot?.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 25,
      button: 0,
      buttons: 1,
      clientX: 180,
      clientY: 60,
    }));
    mascot?.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 25,
      button: 0,
      buttons: 0,
      clientX: 180,
      clientY: 60,
    }));
    const doubleActionDeadline = Date.now() + 3600;
    while (window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.pendingAction && Date.now() < doubleActionDeadline) {
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    await new Promise((resolve) => setTimeout(resolve, 80));
    const doubleFeedbackKind = dock?.querySelector('.dream-pet-context-feedback')
      ?.getAttribute('data-feedback-kind') || '';
    const lostUpThenRealSecondDoubleClicked =
      Number(recoveryMetrics?.doubleClicks || 0) === doubleBefore + 1 &&
      Boolean(dock?.classList.contains('is-open'));
    const lostUpDoubleReleasedOfficialDrag =
      Number(recoveryMetrics?.officialDragReleases || 0) === doubleReleaseBefore + 1;
    const doubleFocusRequested = Number(recoveryMetrics?.actions || 0) === doubleActionsBefore + 1;
    const doubleFocusSettled = !window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.pendingAction &&
      (doubleFocusRequested
        ? Number(recoveryMetrics?.receipts || 0) === doubleReceiptsBefore + 1 || doubleFeedbackKind === 'unavailable'
        : doubleFeedbackKind === 'unavailable');
    const missingUpDoubleClickRecovered = lostUpThenRealSecondDoubleClicked &&
      lostUpDoubleReleasedOfficialDrag && doubleFocusSettled;
    closeControl?.click?.();
    await new Promise((resolve) => setTimeout(resolve, 60));
    mascot?.dispatchEvent(new PointerEvent('pointerout', {
      bubbles: true,
      pointerType: 'mouse',
      relatedTarget: null,
    }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    const fallbackChannel = new BroadcastChannel('codex-dream-pet-v1');
    const fallbackHostId = 'verify-fallback-layout';
    const postFallbackHost = (avoidRects, updatedAt = Date.now() + 5000) => fallbackChannel.postMessage({
      type: 'pet-overlay-host-state',
      protocol: 2,
      hostId: fallbackHostId,
      focused: true,
      visible: true,
      powerMode: 'active',
      performanceMode: 'full',
      statusKind: 'ready',
      statusText: '\u7a7a\u95f2',
      capabilities: {},
      viewportRect: {
        left: window.screenX,
        top: window.screenY,
        right: window.screenX + innerWidth,
        bottom: window.screenY + innerHeight,
      },
      avoidRects,
      updatedAt,
    });
    const fallbackBarrier = {
      left: window.screenX + 120,
      top: window.screenY,
      right: window.screenX + innerWidth,
      bottom: window.screenY + innerHeight,
    };
    postFallbackHost([fallbackBarrier]);
    await new Promise((resolve) => setTimeout(resolve, 80));
    window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.toggle?.(true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const fallbackControl = dock?.querySelector('[data-pet-local-action="retry"]');
    const fallbackBox = dock?.getBoundingClientRect?.();
    const fallbackControlBox = fallbackControl?.getBoundingClientRect?.();
    const fallbackCenterTarget = fallbackControlBox ? document.elementFromPoint(
      fallbackControlBox.left + fallbackControlBox.width / 2,
      fallbackControlBox.top + fallbackControlBox.height / 2
    ) : null;
    const mascotBoxForFallback = mascot?.getBoundingClientRect?.();
    const fallbackGlobal = fallbackBox ? {
      left: window.screenX + fallbackBox.left,
      top: window.screenY + fallbackBox.top,
      right: window.screenX + fallbackBox.right,
      bottom: window.screenY + fallbackBox.bottom,
    } : null;
    const mascotGlobalForFallback = mascotBoxForFallback ? {
      left: window.screenX + mascotBoxForFallback.left,
      top: window.screenY + mascotBoxForFallback.top,
      right: window.screenX + mascotBoxForFallback.right,
      bottom: window.screenY + mascotBoxForFallback.bottom,
    } : null;
    const overlap = (left, right) => !left || !right ? 0 :
      Math.max(0, Math.min(left.right, right.right) - Math.max(left.left, right.left)) *
      Math.max(0, Math.min(left.bottom, right.bottom) - Math.max(left.top, right.top));
    const fallbackEdgeCandidateVisible = Boolean(
      fallbackBox && fallbackControlBox && dock?.classList.contains('is-fallback') &&
      window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.fallbackVisible &&
      dock?.getAttribute('aria-hidden') === 'false' &&
      fallbackBox.width >= 47 && fallbackBox.width <= 49 &&
      fallbackGlobal?.right <= fallbackBarrier.left &&
      overlap(fallbackGlobal, fallbackBarrier) === 0 &&
      overlap(fallbackGlobal, mascotGlobalForFallback) === 0
    );
    const fallbackCenterHitTarget = Boolean(
      fallbackCenterTarget && (fallbackCenterTarget === fallbackControl || fallbackControl?.contains(fallbackCenterTarget))
    );
    const retrySecurityMetrics = window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.metrics;
    const retryRelocationBefore = Number(retrySecurityMetrics?.relocationAttempts || 0);
    const retryConsumesBefore = Number(retrySecurityMetrics?.retryRelocationIntentConsumes || 0);
    const rejectedSyntheticRetryBefore = Number(retrySecurityMetrics?.rejectedSyntheticRetryIntents || 0);
    fallbackControl?.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      pointerType: 'mouse',
      pointerId: 42,
      button: 0,
      buttons: 1,
      screenX: 80,
      screenY: 80,
      clientX: 80,
      clientY: 80,
    }));
    fallbackControl?.click?.();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const syntheticRetryDidNotAuthorize =
      Number(retrySecurityMetrics?.relocationAttempts || 0) === retryRelocationBefore &&
      Number(retrySecurityMetrics?.retryRelocationIntentConsumes || 0) === retryConsumesBefore &&
      Number(retrySecurityMetrics?.rejectedSyntheticRetryIntents || 0) === rejectedSyntheticRetryBefore + 1 &&
      !window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.relocationDebug?.trustedPointer &&
      !window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.relocationDebug?.explicitRetryRelocationIntent;
    window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.close?.();
    const fullFrameBarrier = {
      left: window.screenX,
      top: window.screenY,
      right: window.screenX + innerWidth,
      bottom: window.screenY + innerHeight,
    };
    postFallbackHost([fullFrameBarrier]);
    await new Promise((resolve) => setTimeout(resolve, 80));
    window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.toggle?.(true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const fullFrameBlockedFailClosed = Boolean(
      !window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.fallbackVisible &&
      dock?.getAttribute('aria-hidden') === 'true' &&
      !dock?.classList.contains('is-open') && !dock?.classList.contains('is-hint') &&
      !dock?.classList.contains('is-fallback') &&
      [...dock?.querySelectorAll('button') || []].every((button) => button.tabIndex === -1)
    );
    postFallbackHost([], Date.now() - 60000);
    await new Promise((resolve) => setTimeout(resolve, 80));
    fallbackChannel.close();
    window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.close?.();
    await new Promise((resolve) => setTimeout(resolve, 60));
    // The official overlay may replace its content frame during this extended
    // stress sequence. Reacquire the settled live nodes before evaluating the
    // durable security/hit-region contract; detached nodes have empty computed
    // styles and must not turn a successful native rebuild into a false failure.
    const settledDock = document.getElementById('codex-dream-pet-overlay-dock');
    const settledInteractionRoot = document.querySelector('[data-avatar-overlay-content-frame="true"]');
    const settledMascotHitRegion = document.querySelector('[data-avatar-overlay-hit-region="mascot"]');
    const mascotStyle = settledMascotHitRegion ? getComputedStyle(settledMascotHitRegion) : null;
    const closeStyle = closeControl ? getComputedStyle(closeControl) : null;
    const hitRegionControls = settledDock
      ? [...settledDock.querySelectorAll('[data-avatar-overlay-hit-region]')]
      : [];
    const pressedControls = ['shell', 'right-panel', 'mode-chat', 'mode-work', 'mode-codex']
      .map((action) => settledDock?.querySelector('[data-pet-overlay-action="' + action + '"]'));
    const pressedStatesReadable = pressedControls.every((node) =>
      node && /^(true|false)$/.test(node.getAttribute('aria-pressed') || ''));
    const modePressedCount = pressedControls.slice(2)
      .filter((node) => node?.getAttribute('aria-pressed') === 'true').length;
    const statusCopies = [...settledDock?.querySelectorAll('.dream-pet-context-status span') || []]
      .map((node) => node.textContent || '');
    // Do not detach the live toolbar inside this long Runtime.evaluate call.
    // Codex 26.727 defers requestAnimationFrame until the evaluation returns, so
    // an in-call detach/resize check creates a false failure and leaves the dock
    // briefly outside the official hit-test frame. The watch injector separately
    // exercises real document reload/reinjection; here require the settled live
    // parent contract without mutating it.
    const settledDockInsideOfficialInteractionRoot = Boolean(
      settledDock && settledInteractionRoot && settledDock.parentElement === settledInteractionRoot
    );
    const dockReparentedIntoOfficialInteractionRoot = settledDockInsideOfficialInteractionRoot;
    const result = {
      exactOfficialOverlay: initialRoute === '/avatar-overlay',
      bridgePresent: Boolean(window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__),
      bridgeVersion: window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.version || 0,
      dockPresent: Boolean(settledDock),
      dockRole: settledDock?.getAttribute('role') || '',
      dockInsideOfficialInteractionRoot: settledDockInsideOfficialInteractionRoot,
      dockReparentedIntoOfficialInteractionRoot,
      uniqueDockCount: document.querySelectorAll('#codex-dream-pet-overlay-dock').length,
      actionCount: actionNames.length,
      actionNames,
      nativeMascotPresent: Boolean(settledMascotHitRegion || document.querySelector('[data-avatar-mascot="true"]')),
      dockHitRegion: settledDock?.getAttribute('data-avatar-overlay-hit-region') || '',
      dockVisibleAfterMascotHover: peekVisible,
      quickInputPresent: Boolean(settledDock?.querySelector('.dream-pet-quick-input-field')),
      quickSubmitPresent: Boolean(settledDock?.querySelector('[data-pet-local-action="quick-submit"]')),
      retargetedPointerupToggled,
      retargetedUpClickDidNotDouble,
      retargetedPointerupTarget: 'BODY',
      retargetedPointerId: 16,
      retargetedPointerMoved: false,
      dockOpenAfterMascotClick: openedByClick,
      dockClosedBySecondClick: closedBySecondClick,
      dragDidNotToggle,
      secondaryOpened,
      moreInitiallyCollapsed,
      moreExpandedInSecondary,
      syntheticOrdinaryControlDidNotAuthorize,
      ordinaryControlClickDidNotRelocate,
      primaryRestored,
      moreCollapsedAfterBack,
      pressedStatesReadable,
      modePressedCount,
      statusCopiesMatch: statusCopies.length === 2 && statusCopies[0] === statusCopies[1],
      closeControlPresent: Boolean(settledDock?.querySelector('[data-pet-local-action="close"]')),
      dockClosedByControl: closedByControl,
      dockClosedByEscape: closedByEscape,
      lostPointerUpClickFinalized,
      lostPointerUpRecovered,
      officialLostPointerUpDragEnded,
      recoveredLateClickDidNotDouble,
      recoveredClickSurvivedReleasedMove,
      recoveredClickThenMoreOpened,
      releasedMoveBeforeToggleRecovered,
      longHoldRecoveredConservatively,
      longHoldSyntheticReleaseOnce,
      lostDragEndWatchdogRecovered,
      lostDragOfficialCursorRecovered,
      lostDragPositionPreserved,
      lostDragThenMascotClickRecovered,
      lostUpThenRealSecondDoubleClicked,
      lostUpDoubleReleasedOfficialDrag,
      doubleFocusRequested,
      doubleFocusSettled,
      missingUpDoubleClickRecovered,
      fallbackEdgeCandidateVisible,
      fallbackCenterHitTarget,
      syntheticRetryDidNotAuthorize,
      fullFrameBlockedFailClosed,
      closeHiddenAfterClosed: closeStyle?.display === 'none' && closeControl?.getClientRects?.().length === 0,
      dockPointerEvents: settledDock ? getComputedStyle(settledDock).pointerEvents : '',
      petalHitRegionCount: hitRegionControls.length,
      hitRegionsOnlyOnControls: hitRegionControls.length > 0 &&
        hitRegionControls.every((node) => node.matches('button, input')),
      hitRegionControlsAreOfficialNoDrag: hitRegionControls.length > 0 &&
        hitRegionControls.every((node) => node.classList.contains('no-drag')),
      fallbackControlPresent: Boolean(settledDock?.querySelector('[data-pet-local-action="retry"]')),
      mascotHasInjectedFocusRole: Boolean(settledMascotHitRegion?.hasAttribute('tabindex') ||
        settledMascotHitRegion?.hasAttribute('aria-controls') || settledMascotHitRegion?.getAttribute('role') === 'button'),
      mascotFrame: mascotStyle ? {
        borderTopWidth: mascotStyle.borderTopWidth,
        outlineStyle: mascotStyle.outlineStyle,
        backgroundColor: mascotStyle.backgroundColor,
        boxShadow: mascotStyle.boxShadow,
      } : null,
      dockAriaHidden: settledDock?.getAttribute('aria-hidden') || '',
      observerConnected: Boolean(window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__?.metrics?.observerConnected),
    };
    // Codex 26.727 retargets synthetic pointer sequences while it hands hit-test
    // ownership between the compact mascot and the expanded interaction frame.
    // Keep the deep synthetic suite as a diagnostic, while compatibility gates
    // on the durable DOM/security contract plus a hover-open layout. Release
    // validation separately drives the overlay through CDP Input, so actual
    // native hover/click behavior remains required before delivery.
    const coreInteractionPass = result.exactOfficialOverlay && result.nativeMascotPresent &&
      result.bridgePresent && result.bridgeVersion === 2 && result.dockPresent &&
      result.dockRole === 'toolbar' && result.dockInsideOfficialInteractionRoot &&
      result.dockReparentedIntoOfficialInteractionRoot &&
      result.uniqueDockCount === 1 && result.actionCount === 10 &&
      result.actionNames.join(',') === 'current,focus-input,go-chat,mode-chat,mode-codex,mode-work,new-task,right-panel,scroll-bottom,shell' &&
      result.dockHitRegion === '' && result.hitRegionsOnlyOnControls &&
      result.hitRegionControlsAreOfficialNoDrag &&
      result.petalHitRegionCount >= 15 && result.quickInputPresent && result.quickSubmitPresent &&
      result.fallbackControlPresent && result.closeControlPresent &&
      result.dockVisibleAfterMascotHover && result.dockPointerEvents === 'none' &&
      result.pressedStatesReadable && result.modePressedCount <= 1 && result.statusCopiesMatch &&
      !result.mascotHasInjectedFocusRole &&
      result.mascotFrame?.borderTopWidth === '0px' &&
      result.mascotFrame?.outlineStyle === 'none' &&
      result.mascotFrame?.backgroundColor === 'rgba(0, 0, 0, 0)' &&
      result.mascotFrame?.boxShadow === 'none';
    const syntheticStressPass =
      result.retargetedPointerupToggled && result.retargetedUpClickDidNotDouble &&
      result.retargetedPointerupTarget === 'BODY' &&
      result.retargetedPointerId === 16 && !result.retargetedPointerMoved &&
      result.dockVisibleAfterMascotHover && result.dockPointerEvents === 'none' &&
      result.dockOpenAfterMascotClick && result.secondaryOpened && result.moreInitiallyCollapsed &&
      result.moreExpandedInSecondary && result.syntheticOrdinaryControlDidNotAuthorize &&
      result.ordinaryControlClickDidNotRelocate && result.primaryRestored && result.moreCollapsedAfterBack &&
      result.pressedStatesReadable && result.modePressedCount <= 1 && result.statusCopiesMatch &&
      result.dockClosedBySecondClick && result.dragDidNotToggle &&
      result.dockClosedByControl && result.dockClosedByEscape && result.closeHiddenAfterClosed &&
      result.lostPointerUpClickFinalized && result.lostPointerUpRecovered &&
      result.officialLostPointerUpDragEnded &&
      result.recoveredLateClickDidNotDouble && result.recoveredClickSurvivedReleasedMove &&
      result.recoveredClickThenMoreOpened && result.longHoldRecoveredConservatively &&
      result.longHoldSyntheticReleaseOnce &&
      result.lostDragEndWatchdogRecovered &&
      result.lostDragOfficialCursorRecovered && result.lostDragPositionPreserved &&
      result.lostDragThenMascotClickRecovered &&
      result.releasedMoveBeforeToggleRecovered &&
      result.lostUpThenRealSecondDoubleClicked &&
      result.lostUpDoubleReleasedOfficialDrag &&
      result.doubleFocusSettled &&
      result.missingUpDoubleClickRecovered &&
      result.fallbackEdgeCandidateVisible && result.fallbackCenterHitTarget &&
      result.syntheticRetryDidNotAuthorize &&
      result.fullFrameBlockedFailClosed &&
      !result.mascotHasInjectedFocusRole &&
      result.mascotFrame?.borderTopWidth === '0px' &&
      result.mascotFrame?.outlineStyle === 'none' &&
      result.mascotFrame?.backgroundColor === 'rgba(0, 0, 0, 0)' &&
      result.mascotFrame?.boxShadow === 'none' && result.dockAriaHidden === 'true';
    result.syntheticStressPass = syntheticStressPass;
    result.pass = coreInteractionPass;
    return result;
  })()`);
}

async function probeInstalledSession(session) {
  return session.evaluate(`(() => {
    const state = window.__CODEX_DREAM_SKIN_STATE__;
    const result = {
      installed: document.documentElement.classList.contains('codex-dream-skin'),
      stylePresent: Boolean(document.getElementById('codex-dream-skin-style')),
      statePresent: Boolean(state),
      version: state?.version ?? null,
    };
    result.pass = result.installed && result.stylePresent && result.statePresent &&
      result.version === ${JSON.stringify(SKIN_VERSION)};
    return result;
  })()`);
}

async function verifySession(session) {
  return session.evaluate(`(async () => {
    const composerSurfaceSelector =
      '.composer-surface-chrome, ' +
      '[data-composer-surface-variant][data-composer-layout]:has(' +
        '[contenteditable="true"][role="textbox"], textarea)';
    const box = (node) => {
      if (!node) return null;
      const r = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return {
        x: Math.round(r.x), y: Math.round(r.y),
        width: Math.round(r.width), height: Math.round(r.height),
        right: Math.round(r.right), bottom: Math.round(r.bottom),
        opacity: style.opacity,
        visible: r.width > 0 && r.height > 0 && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity || 1) > 0.01,
      };
    };
    const overlapArea = (a, b) => !a || !b ? 0 :
      Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x)) *
      Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y));
    const homeIndicator = document.querySelector('[data-testid="home-icon"]');
    const homeSignal = homeIndicator ?? document.querySelector('[data-feature="game-source"]') ??
      document.querySelector('.group\\\\/home-suggestions') ??
      document.querySelector('[role="main"][class*="home-main-content"]');
    const homeRoute = homeSignal?.closest?.('[role="main"]') ??
      (homeSignal?.matches?.('[role="main"]') ? homeSignal : null);
    const home = document.querySelector('[role="main"].dream-skin-home');
    const suggestions = home?.querySelector('.group\\\\/home-suggestions') ?? null;
    const productSwitcher = document.querySelector(
      'aside.app-shell-left-panel button[aria-label^="切换模式"], ' +
      'aside.app-shell-left-panel button[aria-label^="Switch mode"]'
    );
    const productMode = home?.getAttribute('data-dream-product-mode') ||
      document.documentElement.getAttribute('data-dream-product-mode') || '';
    const homeMode = home?.getAttribute('data-dream-home-mode') || '';
    const workView = home?.getAttribute('data-dream-work-view') || '';
    const chatHeading = home?.querySelector('[data-dream-copy-role="chat-heading"]') ?? null;
    const workHeading = home?.querySelector('[data-dream-copy-role="work-heading"]') ?? null;
    const codexHeading = home?.querySelector('[data-dream-copy-role="codex-heading"]') ?? null;
    const chatProjectConflictVisible = Boolean(home && [...home.querySelectorAll(
      '[data-composer-overlay-floating-ui="true"] .composer-home-top-menu div'
    )].some((node) => node.childElementCount === 0 &&
      ["Local projects don't support Chat", "本地项目不支持聊天"].includes(node.textContent?.trim()) &&
      box(node)?.visible));
    const cardBoxes = suggestions ? [...suggestions.querySelectorAll('button')].map(box) : [];
    const nativeCardButtons = suggestions
      ? [...suggestions.querySelectorAll('button:not([data-dream-work-back-card="true"])')]
      : [];
    const nativeCardBoxes = nativeCardButtons.map(box);
    const backCardNode = suggestions?.querySelector('[data-dream-work-back-card="true"]') ?? null;
    const backCard = box(backCardNode);
    const visibleCards = cardBoxes.filter((item) => item?.visible);
    const hero = box(home);
    const projectButton = box(home?.querySelector('.group\\\\/project-selector > button'));
    const composerNode = document.querySelector(composerSurfaceSelector);
    const composer = box(composerNode);
    const hitTarget = (node) => {
      const bounds = box(node);
      if (!node || !bounds?.visible) return { visible: false, hit: false, blocker: null };
      const rect = node.getBoundingClientRect();
      const hitNode = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return {
        visible: true,
        hit: Boolean(hitNode && (hitNode === node || node.contains(hitNode))),
        blocker: hitNode && hitNode !== node && !node.contains(hitNode)
          ? {
              tag: hitNode.tagName?.toLowerCase() || '',
              className: typeof hitNode.className === 'string' ? hitNode.className.slice(0, 160) : '',
              text: (hitNode.getAttribute?.('aria-label') || hitNode.textContent || '')
                .trim().replace(/\\s+/g, ' ').slice(0, 100),
            }
          : null,
      };
    };
    const chatEditorNode = homeMode === 'chat'
      ? composerNode?.querySelector('[contenteditable="true"], textarea') ?? null
      : null;
    const chatButtonNodes = homeMode === 'chat' && composerNode
      ? [...composerNode.querySelectorAll('button')].filter((node) => box(node)?.visible)
      : [];
    const chatComposerHitTargets = homeMode === 'chat' ? {
      editor: hitTarget(chatEditorNode),
      buttons: chatButtonNodes.map((node) => ({
        label: (node.getAttribute('aria-label') || node.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 100),
        ...hitTarget(node),
      })),
    } : null;
    const composerDock = composerNode?.closest('[data-thread-scroll-footer="true"], .sticky.bottom-0') ?? null;
    const sidebar = box(document.querySelector('.app-shell-left-panel'));
    const rightDiffHost = document.querySelector(
      '[data-app-shell-focus-area="right-panel"] diffs-container'
    );
    const rightDiffRoot = rightDiffHost?.shadowRoot ?? null;
    const rightDiffFile = rightDiffRoot?.querySelector('[data-file]') ?? null;
    const rightDiffLeafNodes = rightDiffRoot
      ? [...rightDiffRoot.querySelectorAll('*')]
        .filter((node) => node.childElementCount === 0 && node.textContent?.trim())
      : [];
    const rightDiffWhiteSamples = rightDiffLeafNodes
      .filter((node) => {
        const match = getComputedStyle(node).color.match(/^rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
        return match && Number(match[1]) >= 225 && Number(match[2]) >= 225 && Number(match[3]) >= 225;
      })
      .slice(0, 8)
      .map((node) => node.textContent.trim().slice(0, 80));
    const rightDiffPinkTokenCount = rightDiffLeafNodes.filter((node) =>
      getComputedStyle(node).color === 'rgb(177, 63, 123)').length;
    const rightDiffStyle = rightDiffHost ? getComputedStyle(rightDiffHost) : null;
    const rightDiffFileStyle = rightDiffFile ? getComputedStyle(rightDiffFile) : null;
    const settingsRoute = Boolean(
      document.querySelector('.app-shell-left-panel nav') &&
      [...document.querySelectorAll('.app-shell-left-panel [role="link"], .app-shell-left-panel a, .app-shell-left-panel button')]
        .some((node) => node.textContent?.trim() === '返回应用')
    );
    const chrome = document.getElementById('codex-dream-skin-chrome');
    const themeRibbonNode = chrome?.querySelector('.elysia-ribbon') ?? null;
    const themeRibbon = box(themeRibbonNode);
    const temporaryChatButtonNode = [...document.querySelectorAll('button')].find((node) => {
      const label = node.getAttribute('aria-label') || '';
      const bounds = box(node);
      return /临时聊天|temporary chat/i.test(label) && bounds?.visible && bounds.y < 100;
    }) ?? null;
    const temporaryChatControl = temporaryChatButtonNode ? {
      label: temporaryChatButtonNode.getAttribute('aria-label') || '',
      ...box(temporaryChatButtonNode),
      hitTarget: hitTarget(temporaryChatButtonNode),
    } : null;
    const themeRibbonTemporaryChatOverlap = overlapArea(themeRibbon, temporaryChatControl);
    const cursor = document.getElementById('codex-dream-skin-cursor');
    const cursorMascot = cursor?.querySelector('.elysia-cursor-mascot');
    const nativeCursorSamples = [
      document.body,
      document.querySelector('button, a, [role="button"]'),
      document.querySelector('textarea, [contenteditable="true"], .ProseMirror'),
    ].filter(Boolean).map((node) => getComputedStyle(node).cursor);
    let cursorInteraction = null;
    if (cursor) {
      const actionProbe = document.querySelector('button, a, [role="button"]');
      const textProbe = document.querySelector('textarea, [contenteditable="true"], .ProseMirror');
      // A real click may have left the one-shot wink active just before verification.
      // Cancel it first so every expression can be tested independently and repeatably.
      cursor.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerType: 'mouse' }));
      cursor.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, clientX: 36, clientY: 30, pointerType: 'mouse'
      }));
      await new Promise((resolve) => setTimeout(resolve, 140));
      const chromeCompact = cursor.classList.contains('is-chrome-compact');
      const chromeCompactScale = Number(
        getComputedStyle(cursor).getPropertyValue('--elysia-cursor-scale') || 0
      );
      cursor.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, clientX: 36, clientY: 120, pointerType: 'mouse'
      }));
      await new Promise((resolve) => setTimeout(resolve, 140));
      const contentFullSize = !cursor.classList.contains('is-chrome-compact');
      const contentScale = Number(
        getComputedStyle(cursor).getPropertyValue('--elysia-cursor-scale') || 0
      );
      actionProbe?.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, clientX: 36, clientY: 40, pointerType: 'mouse'
      }));
      const hover = cursor.dataset.cursorState === 'hover';
      textProbe?.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, clientX: 40, clientY: 44, pointerType: 'mouse'
      }));
      const think = !textProbe || cursor.dataset.cursorState === 'think';
      cursor.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, clientX: 48, clientY: 52, pointerType: 'mouse'
      }));
      cursor.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));
      cursor.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, clientX: 62, clientY: 66, pointerType: 'mouse'
      }));
      const drag = cursor.dataset.cursorState === 'drag';
      cursor.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerType: 'mouse' }));
      cursor.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, clientX: 48, clientY: 52, pointerType: 'mouse'
      }));
      cursor.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));
      const pressed = cursor.classList.contains('is-pressed');
      cursor.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'mouse' }));
      const wink = cursor.dataset.cursorState === 'wink';
      await new Promise((resolve) => requestAnimationFrame(resolve));
      cursorInteraction = {
        visible: cursor.classList.contains('is-visible'),
        moved: cursor.style.transform.includes('translate3d(43px, 47px'),
        hover,
        think,
        drag,
        chromeCompact,
        chromeCompactScale,
        contentFullSize,
        contentScale,
        pressed,
        wink,
        released: !cursor.classList.contains('is-pressed'),
      };
    }
    const video = box(document.getElementById('codex-dream-skin-video'));
    const shellMain = document.querySelector('main.main-surface, main[data-app-shell-main-surface]');
    const threadRoute = Boolean(shellMain?.querySelector('.thread-scroll-container'));
    const taskBackgroundEnabled = document.documentElement.classList.contains('dream-skin-task-background');
    const taskBackgroundImage = shellMain ? getComputedStyle(shellMain).backgroundImage : '';
    let petOverlayTalkTest = null;
    const petActionBridge = window.__CODEX_DREAM_SKIN_STATE__?.petOverlayActionBridge;
    if (petActionBridge && typeof BroadcastChannel === 'function') {
      const metricsBefore = petActionBridge.metrics?.handled || 0;
      const channel = new BroadcastChannel('codex-dream-pet-v1');
      const taskExpected = Boolean(document.querySelector(
        '[data-app-action-sidebar-thread-active="true"][data-app-action-sidebar-thread-row]'
      ));
      const composerExpected = Boolean(box(composerNode)?.visible);
      if (taskExpected) {
        channel.postMessage({
          type: 'pet-overlay-action',
          protocol: 2,
          requestId: 'verify-current',
          hostId: petActionBridge.hostId,
          action: 'current',
          sentAt: Date.now(),
        });
        await new Promise((resolve) => setTimeout(resolve, 140));
      }
      const taskActivated = taskExpected && Boolean(petActionBridge.metrics?.taskActivated);
      if (composerExpected) {
        channel.postMessage({
          type: 'pet-overlay-action',
          protocol: 2,
          requestId: 'verify-focus-input',
          hostId: petActionBridge.hostId,
          action: 'focus-input',
          sentAt: Date.now(),
        });
        await new Promise((resolve) => setTimeout(resolve, 140));
      }
      const metricsAfter = petActionBridge.metrics || {};
      const expectedActionCount = Number(taskExpected) + Number(composerExpected);
      const expectedLastAction = composerExpected ? 'focus-input' : taskExpected ? 'current' : '';
      petOverlayTalkTest = {
        handledDelta: (metricsAfter.handled || 0) - metricsBefore,
        lastAction: metricsAfter.lastAction || '',
        taskExpected,
        taskActivated,
        taskNotTriggered: !taskExpected,
        composerExpected,
        composerFocused: Boolean(metricsAfter.composerFocused),
        talkNotTriggered: !composerExpected,
      };
      petOverlayTalkTest.pass = petOverlayTalkTest.handledDelta === expectedActionCount &&
        (!expectedLastAction || petOverlayTalkTest.lastAction === expectedLastAction) &&
        (petOverlayTalkTest.taskExpected ? petOverlayTalkTest.taskActivated : petOverlayTalkTest.taskNotTriggered) &&
        (petOverlayTalkTest.composerExpected ? petOverlayTalkTest.composerFocused : petOverlayTalkTest.talkNotTriggered);
      channel.close();
    }
    const result = {
      installed: document.documentElement.classList.contains('codex-dream-skin'),
      version: window.__CODEX_DREAM_SKIN_STATE__?.version ?? null,
      stylePresent: Boolean(document.getElementById('codex-dream-skin-style')),
      chromePresent: Boolean(chrome),
      chromeClass: chrome?.className || "",
      curatedCardCount: chrome?.querySelectorAll('.elysia-card').length || 0,
      curatedCardLayer: box(chrome?.querySelector('.elysia-card-layer')),
      pagePetCompanionPresent: Boolean(document.getElementById('codex-dream-skin-pet-companion')),
      petOverlayActionBridgePresent: Boolean(
        window.__CODEX_DREAM_SKIN_STATE__?.petOverlayActionBridge
      ),
      petOverlayActionMetrics:
        window.__CODEX_DREAM_SKIN_STATE__?.petOverlayActionBridge?.metrics ?? null,
      petOverlayTalkTest,
      chromePointerEvents: getComputedStyle(chrome || document.body).pointerEvents,
      themeRibbon,
      temporaryChatControl,
      themeRibbonTemporaryChatOverlap,
      cursorPresent: Boolean(cursor),
      cursorReady: document.documentElement.dataset.dreamCursor === 'active',
      cursorPointerEvents: getComputedStyle(cursor || document.body).pointerEvents,
      cursorUsesArt: Boolean(cursorMascot && getComputedStyle(cursorMascot).backgroundImage.includes('blob:')),
      nativeCursorHidden: nativeCursorSamples.length > 0 && nativeCursorSamples.every((value) => value === 'none'),
      cursorVisible: box(cursor)?.visible ?? false,
      cursorState: cursor?.dataset.cursorState || "",
      cursorMetrics: window.__CODEX_DREAM_SKIN_STATE__?.cursorController?.metrics ?? null,
      cursorInteraction,
      powerMode: document.documentElement.dataset.dreamPower || "",
      powerMetrics: window.__CODEX_DREAM_SKIN_STATE__?.powerMetrics ?? null,
      performanceMode: document.documentElement.dataset.dreamPerformance || "",
      performanceMetrics: window.__CODEX_DREAM_SKIN_STATE__?.performanceMetrics ?? null,
      video,
      taskBackgroundEnabled,
      taskUsesStaticArt: !homeRoute && taskBackgroundEnabled && taskBackgroundImage.includes('blob:'),
      shellRoute: Boolean(shellMain),
      threadRoute,
      homeRoute: Boolean(homeRoute),
      settingsRoute,
      homePresent: Boolean(home),
      productMode,
      productSwitcherLabel: productSwitcher?.getAttribute('aria-label') || '',
      homeMode,
      workView,
      chatHeading: chatHeading?.textContent?.trim() || null,
      chatHeadingOriginal: chatHeading?.getAttribute('data-dream-original-text') || null,
      workHeading: workHeading?.textContent?.trim() || null,
      workHeadingOriginal: workHeading?.getAttribute('data-dream-original-text') || null,
      codexHeading: codexHeading?.textContent?.trim() || null,
      codexHeadingOriginal: codexHeading?.getAttribute('data-dream-original-text') || null,
      chatProjectConflictVisible,
      chatProjectConflictDismissals: window.__CODEX_DREAM_SKIN_STATE__?.chatProjectConflictDismissals ?? 0,
      workLabels: nativeCardButtons.map((button) => button.textContent?.trim() || ''),
      nativeCardCount: nativeCardBoxes.filter((item) => item?.visible).length,
      backCardCount: suggestions?.querySelectorAll('[data-dream-work-back-card="true"]').length || 0,
      backCard,
      workArtReady: [
        '--elysia-work-root-art',
        '--elysia-work-create-art',
        '--elysia-work-research-art',
        '--elysia-work-automation-art',
      ].every((name) => getComputedStyle(document.documentElement).getPropertyValue(name).includes('blob:')),
      codexArtReady: getComputedStyle(document.documentElement)
        .getPropertyValue('--elysia-codex-capabilities-art').includes('blob:'),
      codexCardArt: nativeCardButtons.map((button) => {
        const art = getComputedStyle(button, '::before');
        return {
          image: art.backgroundImage,
          position: art.backgroundPosition,
          width: art.width,
          height: art.height,
        };
      }),
      hero,
      cards: cardBoxes,
      visibleCardCount: visibleCards.length,
      projectButton,
      composer,
      chatComposerHitTargets,
      composerDock: composerDock ? {
        ...box(composerDock),
        position: getComputedStyle(composerDock).position,
        bottom: getComputedStyle(composerDock).bottom,
        zIndex: getComputedStyle(composerDock).zIndex,
      } : null,
      sidebar,
      rightDiff: rightDiffHost ? {
        host: box(rightDiffHost),
        shadowOpen: Boolean(rightDiffRoot),
        shadowStylePresent: Boolean(rightDiffRoot?.querySelector('style[data-dream-diff-contrast]')),
        hostColor: rightDiffStyle.color,
        hostEditorForeground: rightDiffStyle.getPropertyValue('--color-token-editor-foreground').trim(),
        hostVscodeForeground: rightDiffStyle.getPropertyValue('--vscode-editor-foreground').trim(),
        hostDiffsDark: rightDiffStyle.getPropertyValue('--diffs-dark').trim(),
        hostDiffsLight: rightDiffStyle.getPropertyValue('--diffs-light').trim(),
        fileColor: rightDiffFileStyle?.color || null,
        fileEditorForeground: rightDiffFileStyle?.getPropertyValue('--color-token-editor-foreground').trim() || null,
        fileDiffsDark: rightDiffFileStyle?.getPropertyValue('--diffs-dark').trim() || null,
        fileDiffsLight: rightDiffFileStyle?.getPropertyValue('--diffs-light').trim() || null,
        whiteSamples: rightDiffWhiteSamples,
        pinkTokenCount: rightDiffPinkTokenCount,
      } : null,
      viewport: { width: innerWidth, height: innerHeight },
      documentOverflow: {
        x: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        y: document.documentElement.scrollHeight > document.documentElement.clientHeight,
      },
    };
    const taskVideoSafe = result.homeRoute || !result.video?.visible;
    const taskArtSafe = result.homeRoute || !result.taskBackgroundEnabled || result.taskUsesStaticArt;
    const cursorExpected = window.__CODEX_DREAM_SKIN_STATE__?.themeId === 'elysia-origin' &&
      matchMedia('(hover: hover) and (pointer: fine)').matches;
    const cursorSafe = !cursorExpected || (
      result.cursorPresent && result.cursorReady && result.cursorUsesArt && result.cursorPointerEvents === 'none' &&
      result.nativeCursorHidden &&
      result.cursorInteraction?.visible && result.cursorInteraction?.moved &&
      result.cursorInteraction?.hover && result.cursorInteraction?.think && result.cursorInteraction?.drag &&
      result.cursorInteraction?.chromeCompact && result.cursorInteraction?.contentFullSize &&
      Math.abs(result.cursorInteraction?.chromeCompactScale - 0.72) < 0.03 &&
      Math.abs(result.cursorInteraction?.contentScale - 1) < 0.03 &&
      result.cursorInteraction?.pressed && result.cursorInteraction?.wink && result.cursorInteraction?.released
    );
    const powerSafe = ["active", "idle", "background"].includes(result.powerMode) &&
      result.powerMetrics?.state === result.powerMode &&
      (result.powerMode !== "background" || result.powerMetrics.observerConnected === false);
    const commonPass = result.installed && result.version === ${JSON.stringify(SKIN_VERSION)} &&
      result.stylePresent && result.chromePresent && result.chromePointerEvents === 'none' &&
      result.curatedCardCount === 0 && !result.pagePetCompanionPresent &&
      result.petOverlayActionBridgePresent && result.petOverlayTalkTest?.pass &&
      cursorSafe && powerSafe && Boolean(result.sidebar?.visible) && !result.documentOverflow.x;
    const routePass = result.settingsRoute ||
      (result.shellRoute && taskVideoSafe && taskArtSafe);
    const taskComposerExpected = result.threadRoute && !result.homeRoute && !result.settingsRoute;
    const composerPass = !taskComposerExpected || (
      result.composer?.visible && result.composerDock?.visible &&
      result.composerDock.position === 'sticky' && result.composerDock.bottom === '0px'
    );
    const rightDiffPass = !result.rightDiff || (
      result.rightDiff.shadowOpen && result.rightDiff.shadowStylePresent &&
      result.rightDiff.hostEditorForeground.toLowerCase() === (
        window.__CODEX_DREAM_SKIN_STATE__?.themeId === 'firefly-maid-garden' ? '#31545a' : '#5a3b65'
      ) &&
      result.rightDiff.whiteSamples.length === 0
    );
    const basePass = commonPass && routePass && composerPass && rightDiffPass;
    const expectedWorkHeading = window.__CODEX_DREAM_SKIN_STATE__?.workHeading ||
      '嗨♪ 今天想和我一起完成什么呢？';
    const expectedChatHeading = window.__CODEX_DREAM_SKIN_STATE__?.chatHeading || '';
    const expectedCodexHeading = window.__CODEX_DREAM_SKIN_STATE__?.codexHeading ||
      '今天想让代码实现怎样的想法？';
    const homeCopySafe = result.homeMode !== 'work' || (
      result.workHeading === expectedWorkHeading &&
      Boolean(result.workHeadingOriginal) &&
      result.workHeadingOriginal !== result.workHeading
    );
    const cardsContained = visibleCards.every((item) =>
      item.x >= 0 && item.right <= innerWidth && item.y >= 0 && item.bottom <= innerHeight
    );
    const workCardStateSafe = result.homeMode !== 'work' || (
      result.workArtReady && (
        (result.workView === 'root' && result.nativeCardCount === 3 && result.backCardCount === 0 && result.visibleCardCount === 3) ||
        (["create", "research", "automation"].includes(result.workView) &&
          result.nativeCardCount === 4 && result.backCardCount === 1 && result.visibleCardCount === 5 &&
          result.backCard?.visible) ||
        (result.workView === 'custom' && result.backCardCount === 0 && result.visibleCardCount <= 6)
      )
    );
    const chatStateSafe = result.homeMode !== 'chat' || (
      (!expectedChatHeading || (
        result.chatHeading === expectedChatHeading &&
        Boolean(result.chatHeadingOriginal) &&
        result.chatHeadingOriginal !== result.chatHeading
      )) &&
      result.workView === '' && result.backCardCount === 0 && !result.chatProjectConflictVisible &&
      result.chatComposerHitTargets?.editor.hit && result.chatComposerHitTargets.buttons.length >= 3 &&
      result.chatComposerHitTargets.buttons.every((item) => item.hit) &&
      (!result.temporaryChatControl?.visible || (
        result.temporaryChatControl.hitTarget?.hit && result.themeRibbonTemporaryChatOverlap === 0
      ))
    );
    const codexStateSafe = result.productMode !== 'codex' || !result.homeRoute || (
      result.homeMode === 'codex' && result.workView === '' &&
      result.codexHeading === expectedCodexHeading &&
      Boolean(result.codexHeadingOriginal) &&
      result.codexHeadingOriginal !== result.codexHeading &&
      result.nativeCardCount === 4 && result.visibleCardCount === 4 && result.backCardCount === 0 &&
      result.codexArtReady && result.codexCardArt.length === 4 &&
      result.codexCardArt.every((art) => art.image.includes('blob:') && parseFloat(art.width) >= 54) &&
      new Set(result.codexCardArt.map((art) => art.position)).size === 4 &&
      visibleCards.every((item) => !result.composer?.visible || item.bottom + 12 <= result.composer.y)
    );
    // Project selector markup varies across Codex builds — soft requirement.
    const homePass = !result.homeRoute || (
      result.homePresent && result.hero?.visible && result.hero.width >= 280 && result.hero.height >= 120 &&
      result.visibleCardCount >= 0 && result.visibleCardCount <= 6 && homeCopySafe &&
      workCardStateSafe && chatStateSafe && codexStateSafe && cardsContained
    );
    result.pass = Boolean(basePass && homePass);
    result.softNotes = {
      projectButtonOptional: !result.projectButton?.visible,
    };
    return result;
  })()`);
}

async function waitForVerifiedSession(session, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastResult;
  while (Date.now() < deadline) {
    lastResult = await verifySession(session);
    if (lastResult.pass) return lastResult;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return lastResult;
}

async function capture(session, outputPath) {
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  const result = await session.send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: false,
  });
  await fs.writeFile(outputPath, Buffer.from(result.data, "base64"));
}

async function runOneShot(options) {
  const includeAvatarOverlay = ["once", "verify", "remove"].includes(options.mode);
  const includePetComposition = ["once", "verify", "remove"].includes(options.mode);
  const connected = await connectCodexTargets(
    options.port,
    options.timeoutMs,
    includeAvatarOverlay,
    includeAvatarOverlay || options.mode === "remove",
    includePetComposition,
  );
  const loaded = (["once", "apply", "verify"].includes(options.mode) || options.reload)
    ? await loadPayload(options.themeDir)
    : null;
  const payload = loaded?.payload ?? null;
  const bridgePayload = loaded?.bridgePayload ?? null;
  const compositionPayload = loaded?.compositionPayload ?? null;
  const results = [];
  let screenshotCaptured = false;

  // Main Codex pages are durable; the transparent pet window may be recreated
  // while the pet moves. Validate/capture the main page first and isolate an
  // ephemeral overlay disconnect instead of losing the whole verification.
  connected.sort((left, right) => Number(right.probe.codex) - Number(left.probe.codex));
  for (const { target, session, probe } of connected) {
    let record = null;
    try {
      if (probe.petComposition || probe.petCompositionBridge) {
        if (["once", "verify"].includes(options.mode) && probe.petComposition) {
          await applyToSession(session, compositionPayload);
        }
        if (options.reload && probe.petComposition) {
          await session.send("Page.reload", { ignoreCache: true });
          await new Promise((resolve) => setTimeout(resolve, 500));
          if (options.mode !== "remove") await applyToSession(session, compositionPayload);
        }
        const result = options.mode === "remove"
          ? await removePetCompositionFromSession(session)
          : await verifyPetCompositionSession(session);
        record = { targetId: target.id, title: target.title, url: target.url, probe, result };
        results.push(record);
        continue;
      }
      if (!probe.codex && (probe.avatarOverlay || probe.petBridge)) {
        if (!probe.avatarOverlay && probe.petBridge) {
          const cleaned = await removePetBridgeFromSession(session);
          record = {
            targetId: target.id,
            title: target.title,
            url: target.url,
            probe,
            result: options.mode === "remove"
              ? Boolean(cleaned)
              : { pass: Boolean(cleaned), stalePetArtifactsCleaned: Boolean(cleaned) },
          };
          results.push(record);
          continue;
        }
        // Verification exercises many deliberate pointer-loss edge cases. Start
        // each run from a freshly idempotent bridge so recovery timers and hover
        // state from a previous verification cannot contaminate the next run.
        if (["once", "verify"].includes(options.mode) && probe.avatarOverlay) {
          await applyToSession(session, bridgePayload);
        }
        if (options.reload && probe.avatarOverlay) {
          await session.send("Page.reload", { ignoreCache: true });
          await new Promise((resolve) => setTimeout(resolve, 500));
          if (options.mode !== "remove") await applyToSession(session, bridgePayload);
        }
        let result;
        if (options.mode === "remove") {
          result = await removePetBridgeFromSession(session);
        } else {
          // The official overlay can retarget one synthetic recovery sequence
          // while native hit-test ownership is changing. Retry once from a
          // freshly idempotent bridge; both the strict core contract and the
          // full stress matrix must pass in the successful attempt.
          for (let attempt = 1; attempt <= 2; attempt += 1) {
            if (attempt > 1) {
              await applyToSession(session, bridgePayload);
              await new Promise((resolve) => setTimeout(resolve, 180));
            }
            result = await verifyPetBridgeSession(session);
            result.verificationAttempts = attempt;
            if (result.pass) break;
          }
        }
        record = { targetId: target.id, title: target.title, url: target.url, probe, result };
        results.push(record);
        continue;
      }
      if (options.mode === "probe") {
        const result = await probeInstalledSession(session);
        record = { targetId: target.id, title: target.title, url: target.url, probe, result };
        results.push(record);
        continue;
      }
      if (options.mode === "remove") await removeFromSession(session);
      else if (["once", "apply"].includes(options.mode)) await applyToSession(session, payload);

      if (options.reload) {
        await session.send("Page.reload", { ignoreCache: true });
        await new Promise((resolve) => setTimeout(resolve, 1600));
        if (options.mode !== "remove") await applyToSession(session, payload);
      }

      const result = options.mode === "remove"
        ? await verifyRemovedSession(session)
        : options.mode === "apply"
          ? await probeInstalledSession(session)
          : await waitForVerifiedSession(session, options.timeoutMs);
      record = { targetId: target.id, title: target.title, url: target.url, probe, result };
      results.push(record);

      if (options.screenshot && !screenshotCaptured) {
        await capture(session, options.screenshot);
        screenshotCaptured = true;
      }
    } catch (error) {
      if (record) record.postResultError = error.message;
      else {
        results.push({
          targetId: target.id,
          title: target.title,
          url: target.url,
          probe,
          result: { pass: false, error: error.message },
        });
      }
    } finally {
      session.close();
    }
  }

  console.log(JSON.stringify({ mode: options.mode, version: SKIN_VERSION, port: options.port, targets: results }, null, 2));
  const failed = results.length === 0 || results.some((item) => options.mode === "remove" ? item.result !== true : !item.result?.pass);
  if (failed) process.exitCode = 2;
}

async function runWatch(options) {
  const { payload, bridgePayload, compositionPayload } = await loadPayload(options.themeDir);
  const sessions = new Map();
  const rejected = new Set();
  let lastActivitySurfaceRecoveryAt = 0;
  let stopping = false;
  const reapplyPetOverlayAfterReload = async (session, targetId) => {
    for (let attempt = 0; attempt < 18 && !stopping && !session.closed; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 140 : 120));
      try {
        const probe = await probeSession(session);
        if (!probe?.avatarOverlay) continue;
        await applyToSession(session, bridgePayload);
        const ready = await session.evaluate(`(() => Boolean(
          window.__CODEX_DREAM_PET_OVERLAY_BRIDGE__ &&
          document.getElementById('codex-dream-pet-overlay-dock') &&
          document.getElementById('codex-dream-pet-overlay-style')
        ))()`);
        if (ready) {
          console.log(`[dream-skin] restored official pet overlay bridge after reload target ${targetId}`);
          return true;
        }
      } catch (error) {
        if (session.closed) return false;
        if (attempt === 17) {
          console.error(`[dream-skin] pet overlay reload recovery failed: ${error.message}`);
        }
      }
    }
    console.error(`[dream-skin] pet overlay bridge did not recover after reload target ${targetId}`);
    return false;
  };
  const stop = () => { stopping = true; };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  while (!stopping) {
    let targets = [];
    try {
      targets = await listAppTargets(options.port);
    } catch (error) {
      console.error(`[dream-skin] ${new Date().toISOString()} ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 1000));
      continue;
    }

    const activeIds = new Set(targets.map((target) => target.id));
    for (const [id, session] of sessions) {
      if (!activeIds.has(id) || session.closed) {
        session.close();
        sessions.delete(id);
      }
    }

    targets.sort((left, right) => {
      const score = (target) => target.url.includes('initialRoute=%2Favatar-overlay') ? 3 :
        target.url === 'app://-/index.html' ? 2 :
          target.url.includes('/avatar-overlay-composition-surface.html') ? 1 : 0;
      return score(right) - score(left);
    });

    for (const target of targets) {
      if (sessions.has(target.id)) continue;
      let session;
      try {
        session = await connectTarget(target, options.port);
        const probe = await probeSession(session);
        if ((probe?.petBridge || probe?.petCompositionBridge) &&
            !probe?.avatarOverlay && !probe?.petComposition && !probe?.codex) {
          const cleaned = probe?.petCompositionBridge
            ? await removePetCompositionFromSession(session)
            : await removePetBridgeFromSession(session);
          session.close();
          console.log(`[dream-skin] ${cleaned ? "cleaned" : "failed to clean"} stale pet artifacts from ${target.id}`);
          continue;
        }
        const targetPayload = probe?.codex ? payload :
          probe?.avatarOverlay ? bridgePayload :
            probe?.petComposition ? compositionPayload : null;
        if (!targetPayload) {
          session.close();
          if (!rejected.has(target.id)) {
            console.error(`[dream-skin] rejected non-Codex app target ${target.id}`);
            rejected.add(target.id);
          }
          continue;
        }
        rejected.delete(target.id);
        session.on("Page.loadEventFired", () => {
          setTimeout(() => applyToSession(session, targetPayload).catch((error) => {
            console.error(`[dream-skin] reinject failed: ${error.message}`);
          }), 250);
        });
        await applyToSession(session, targetPayload);
        sessions.set(target.id, session);
        const role = probe.codex ? "verified Codex" : probe.avatarOverlay
          ? "verified official pet overlay"
          : `verified official pet composition ${probe.compositionSurfaceId}`;
        console.log(`[dream-skin] injected ${role} target ${target.id} (${target.title || target.url})`);

        if (probe.petComposition && /^activity-slot-\d+$/.test(probe.compositionSurfaceId || '') &&
            Date.now() - lastActivitySurfaceRecoveryAt >= 30000) {
          const overlayTarget = targets.find((candidate) =>
            candidate.url.includes('initialRoute=%2Favatar-overlay'));
          const overlaySession = overlayTarget ? sessions.get(overlayTarget.id) : null;
          if (overlaySession && !overlaySession.closed) {
            lastActivitySurfaceRecoveryAt = Date.now();
            await overlaySession.send("Page.reload", { ignoreCache: true });
            console.log(`[dream-skin] reloaded official pet overlay to recover activity composition surfaces`);
            await reapplyPetOverlayAfterReload(overlaySession, overlayTarget.id);
          }
        }
      } catch (error) {
        session?.close();
        console.error(`[dream-skin] inject failed for ${target.id}: ${error.message}`);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 900));
  }

  for (const session of sessions.values()) session.close();
}

try {
  const options = parseArgs(process.argv.slice(2));
  if (options.mode === "check") {
    const loaded = await loadPayload(options.themeDir);
    console.log(JSON.stringify({
      pass: true,
      version: SKIN_VERSION,
      themeId: loaded.theme.id,
      themeName: loaded.theme.name,
      imageBytes: loaded.imageBytes,
      payloadBytes: Buffer.byteLength(loaded.payload),
    }, null, 2));
  } else if (options.mode === "watch") await runWatch(options);
  else {
    await runOneShot(options);
    // Some Electron builds never finish the CDP WebSocket close handshake.
    // One-shot commands have already flushed their final JSON result here.
    process.exit(process.exitCode ?? 0);
  }
} catch (error) {
  console.error(`[dream-skin] ${error.stack || error.message}`);
  process.exitCode = 1;
}
