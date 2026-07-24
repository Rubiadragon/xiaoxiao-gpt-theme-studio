import fs from "node:fs/promises";
import path from "node:path";

function parseArgs(argv) {
  const result = {
    port: 9341,
    output: null,
    inspect: false,
    screenshot: true,
    actions: [],
    taskTitles: [],
    width: null,
    height: null,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (item === "--port") result.port = Number(argv[++index]);
    else if (item === "--output") result.output = path.resolve(argv[++index]);
    else if (item === "--inspect") result.inspect = true;
    else if (item === "--no-screenshot") result.screenshot = false;
    else if (item === "--action") result.actions.push(argv[++index]);
    else if (item === "--task-title") result.taskTitles.push(argv[++index]);
    else if (item === "--width") result.width = Number(argv[++index]);
    else if (item === "--height") result.height = Number(argv[++index]);
    else throw new Error(`未知参数：${item}`);
  }
  if (!Number.isInteger(result.port) || result.port < 1024 || result.port > 65535) {
    throw new Error("端口必须是 1024–65535 之间的整数");
  }
  if ((result.width === null) !== (result.height === null)) {
    throw new Error("--width 与 --height 必须同时提供");
  }
  if (result.width !== null && (
    !Number.isInteger(result.width) || result.width < 640 || result.width > 3840 ||
    !Number.isInteger(result.height) || result.height < 600 || result.height > 2160
  )) {
    throw new Error("视口必须是 640–3840 × 600–2160 的整数尺寸");
  }
  if (!result.output) throw new Error("请使用 --output 指定 PNG 路径");
  const allowedActions = new Set([
    "new-chat",
    "hide-sidebar",
    "show-sidebar",
    "home-chat",
    "home-work",
    "open-product-menu",
    "product-chatgpt",
    "product-codex",
    "open-plugins",
    "open-account-menu",
    "open-settings",
    "open-first-output",
    "open-first-raw-output",
    "back-to-app",
    "toggle-shell",
    "toggle-right-sidebar",
    "test-home-composer",
    "work-create",
    "work-research",
    "work-automation",
    "work-return",
    "dismiss-voice-banner",
    "history-back",
    "escape",
  ]);
  for (const action of result.actions) {
    if (!allowedActions.has(action)) throw new Error(`不支持的演示动作：${action}`);
  }
  return result;
}

class CdpClient {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
  }

  async open() {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("连接 Codex 超时")), 5000);
      this.socket.addEventListener("open", () => {
        clearTimeout(timer);
        resolve();
      }, { once: true });
      this.socket.addEventListener("error", () => {
        clearTimeout(timer);
        reject(new Error("无法连接 Codex 调试页面"));
      }, { once: true });
    });
    this.socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (!message.id) return;
      const waiter = this.pending.get(message.id);
      if (!waiter) return;
      this.pending.delete(message.id);
      if (message.error) waiter.reject(new Error(message.error.message));
      else waiter.resolve(message.result);
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.socket.close();
  }
}

const options = parseArgs(process.argv.slice(2));
if (typeof WebSocket !== "function") {
  throw new Error("当前 Node 缺少 WebSocket；请使用官方 ChatGPT 内置 Node 运行此脚本");
}

const targetList = await fetch(`http://127.0.0.1:${options.port}/json/list`).then((response) => {
  if (!response.ok) throw new Error(`无法读取本机调试端点：HTTP ${response.status}`);
  return response.json();
});
const target = targetList.find((item) => item.type === "page" && item.url === "app://-/index.html");
if (!target) throw new Error("没有找到 Codex 主页面，请先从“小小GPT美化工坊”应用主题");

const endpoint = new URL(target.webSocketDebuggerUrl);
if (endpoint.protocol !== "ws:" || endpoint.hostname !== "127.0.0.1" || Number(endpoint.port) !== options.port) {
  throw new Error("拒绝连接非本机调试端点");
}

const client = new CdpClient(endpoint.href);
await client.open();
try {
  await client.send("Page.enable");
  if (options.width !== null) {
    await client.send("Emulation.setDeviceMetricsOverride", {
      width: options.width,
      height: options.height,
      deviceScaleFactor: 1,
      mobile: false,
    });
  }
  await client.send("Page.bringToFront");
  const clickVisibleControl = async (expression, label) => {
    const location = await client.send("Runtime.evaluate", {
      expression: `(() => {
        const node = ${expression};
        if (!node) return null;
        const rect = node.getBoundingClientRect();
        return {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          left: rect.left,
          bottom: rect.bottom,
          text: (node.innerText || node.textContent || "").trim()
        };
      })()`,
      returnByValue: true,
    });
    const point = location.result.value;
    if (!point) throw new Error(`找不到演示控件：${label}`);
    await client.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y, buttons: 0 });
    await client.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", buttons: 1, clickCount: 1 });
    await client.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", buttons: 0, clickCount: 1 });
    return point;
  };
  const actionResults = [];
  for (const action of options.actions) {
    if (action === "escape") {
      await client.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
      await client.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
      await new Promise((resolve) => setTimeout(resolve, 420));
      actionResults.push({ action, label: action, href: "app://-/index.html" });
      continue;
    }
    if (action === "open-product-menu" || action === "product-chatgpt" || action === "product-codex") {
      const switcherPoint = await clickVisibleControl(
        `[...document.querySelectorAll("button")].find((node) => /切换模式|Switch mode/i.test(node.getAttribute("aria-label") || ""))`,
        action,
      );
      await new Promise((resolve) => setTimeout(resolve, 320));
      if (action !== "open-product-menu") {
        const wanted = action === "product-codex" ? "Codex" : "ChatGPT";
        try {
          await clickVisibleControl(
            `[...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"], button')].find((node) => (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim() === ${JSON.stringify(wanted)})`,
            action,
          );
        } catch {
          const x = switcherPoint.left + 96;
          const y = switcherPoint.bottom + (wanted === "Codex" ? 102 : 43);
          await client.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, buttons: 0 });
          await client.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
          await client.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 1100));
      actionResults.push({ action, label: action, href: "app://-/index.html" });
      continue;
    }
    if (action === "open-account-menu" || action === "open-settings") {
      await clickVisibleControl(
        `[...document.querySelectorAll("button")].find((node) => /打开个人资料菜单|Open profile menu/i.test(node.getAttribute("aria-label") || ""))`,
        action,
      );
      await new Promise((resolve) => setTimeout(resolve, 360));
      if (action === "open-settings") {
        await clickVisibleControl(
          `[...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], button')].find((node) => /^(设置|Settings)(?:\\s|$)/.test((node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim()))`,
          action,
        );
        await new Promise((resolve) => setTimeout(resolve, 900));
      }
      actionResults.push({ action, label: action, href: "app://-/index.html" });
      continue;
    }
    if (action === "open-first-output") {
      await clickVisibleControl(
        `(() => {
          const panel = document.querySelector('[data-pip-obstacle="thread-summary-panel"]');
          if (!panel) return null;
          const items = [...panel.querySelectorAll('button, a, [role="button"]')];
          return items.find((node) => /\\.(png|jpe?g|webp|gif|svg|md|txt|json|css|js|mjs|swift)\\b/i.test(
            (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim()
          ));
        })()`,
        action,
      );
      await new Promise((resolve) => setTimeout(resolve, 900));
      actionResults.push({ action, label: action, href: "app://-/index.html" });
      continue;
    }
    if (action === "open-first-raw-output") {
      await clickVisibleControl(
        `[...document.querySelectorAll('button')].find((node) => /显示原始工具调用输出|Show raw tool call output/i.test(
          node.getAttribute("aria-label") || ""
        ))`,
        action,
      );
      await new Promise((resolve) => setTimeout(resolve, 700));
      actionResults.push({ action, label: action, href: "app://-/index.html" });
      continue;
    }
    if (action === "test-home-composer") {
      const marker = `dream-home-input-${Date.now()}`;
      const editorPoint = await clickVisibleControl(
        `document.querySelector('[role="main"].dream-skin-home .composer-surface-chrome [contenteditable="true"], [role="main"].dream-skin-home .composer-surface-chrome textarea')`,
        action,
      );
      await client.send("Input.insertText", { text: marker });
      const inserted = await client.send("Runtime.evaluate", {
        expression: `(() => {
          const editor = document.querySelector('[role="main"].dream-skin-home .composer-surface-chrome [contenteditable="true"], [role="main"].dream-skin-home .composer-surface-chrome textarea');
          return (editor?.value || editor?.innerText || editor?.textContent || "").includes(${JSON.stringify(marker)});
        })()`,
        returnByValue: true,
      });
      await client.send("Input.dispatchKeyEvent", { type: "keyDown", key: "a", code: "KeyA", modifiers: 4 });
      await client.send("Input.dispatchKeyEvent", { type: "keyUp", key: "a", code: "KeyA", modifiers: 4 });
      await client.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Backspace", code: "Backspace" });
      await client.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Backspace", code: "Backspace" });
      const addPoint = await clickVisibleControl(
        `[...document.querySelectorAll('[role="main"].dream-skin-home .composer-surface-chrome button')].find((node) => /添加文件|添加内容|Add files|Add content/i.test(node.getAttribute("aria-label") || ""))`,
        `${action}:add-content`,
      );
      await new Promise((resolve) => setTimeout(resolve, 260));
      const addMenu = await client.send("Runtime.evaluate", {
        expression: `(() => {
          const trigger = [...document.querySelectorAll('[role="main"].dream-skin-home .composer-surface-chrome button')]
            .find((node) => /添加文件|添加内容|Add files|Add content/i.test(node.getAttribute("aria-label") || ""));
          const expanded = trigger?.getAttribute("aria-expanded") === "true" || trigger?.getAttribute("data-state") === "open";
          const floating = [...document.querySelectorAll('[role="menu"], [role="listbox"], [role="dialog"], [data-radix-popper-content-wrapper]')]
            .some((node) => {
              const rect = node.getBoundingClientRect();
              const style = getComputedStyle(node);
              return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
            });
          return expanded || floating;
        })()`,
        returnByValue: true,
      });
      await client.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
      await client.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
      await new Promise((resolve) => setTimeout(resolve, 180));
      const modelPoint = await clickVisibleControl(
        `[...document.querySelectorAll('[role="main"].dream-skin-home .composer-surface-chrome button')].find((node) => {
          const text = (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim();
          return text && !/完全访问|Full access/i.test(text) && /(Pro|Sol|GPT|Auto|自动|高|中|低|High|Medium|Low)/i.test(text);
        })`,
        `${action}:model`,
      );
      await new Promise((resolve) => setTimeout(resolve, 260));
      const modelMenu = await client.send("Runtime.evaluate", {
        expression: `(() => [...document.querySelectorAll('[role="menu"], [role="listbox"], [role="dialog"]')].some((node) => {
          const rect = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
        }))()`,
        returnByValue: true,
      });
      await client.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
      await client.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
      actionResults.push({
        action,
        label: action,
        href: "app://-/index.html",
        editorPoint,
        inserted: inserted.result.value,
        addPoint,
        addMenuOpened: addMenu.result.value,
        modelPoint,
        modelMenuOpened: modelMenu.result.value,
      });
      continue;
    }
    if (action === "work-create" || action === "work-research" || action === "work-automation" || action === "work-return") {
      const pattern = action === "work-create"
        ? "创建文件|搭建网站|Create"
        : action === "work-research"
          ? "调研|规划|Research"
          : action === "work-automation"
            ? "自动处理|重复性工作|Automat"
            : "返回上一级|Back";
      const point = await clickVisibleControl(
        `[...document.querySelectorAll('[role="main"].dream-skin-home button')].find((node) => new RegExp(${JSON.stringify(pattern)}, "i").test(
          (node.innerText || node.textContent || node.getAttribute("aria-label") || "").replace(/\\s+/g, " ").trim()
        ))`,
        action,
      );
      await new Promise((resolve) => setTimeout(resolve, 900));
      actionResults.push({ action, label: action, href: "app://-/index.html", point });
      continue;
    }
    if (action === "dismiss-voice-banner") {
      const control = await client.send("Runtime.evaluate", {
        expression: `(() => {
          const node = [...document.querySelectorAll("button")].find((button) =>
            /Dismiss voice chat banner|关闭语音聊天横幅/i.test(button.getAttribute("aria-label") || "")
          );
          if (!node) return false;
          node.click();
          return true;
        })()`,
        returnByValue: true,
      });
      await new Promise((resolve) => setTimeout(resolve, 420));
      actionResults.push({
        action,
        label: control.result.value ? "dismissed" : "not-present",
        href: "app://-/index.html",
      });
      continue;
    }
    const actionResult = await client.send("Runtime.evaluate", {
      expression: `(async () => {
        const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
        const visible = (node) => {
          if (!node) return false;
          const rect = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
        };
        const text = (node) => (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim();
        const buttons = () => [...document.querySelectorAll("button")].filter(visible);
        const click = (node, label) => {
          if (!node) throw new Error("找不到演示控件：" + label);
          node.click();
          return label;
        };
        const action = ${JSON.stringify(action)};
        let label = action;
        if (action === "new-chat") {
          label = click(buttons().find((node) =>
            ["新聊天", "New chat", "新建任务", "New task"].includes(text(node))
          ), action);
        } else if (action === "hide-sidebar") {
          const control = buttons().find((node) => /隐藏边栏|Hide sidebar/i.test(node.getAttribute("aria-label") || ""));
          label = control ? click(control, action) : "sidebar-already-hidden";
        } else if (action === "show-sidebar") {
          const control = buttons().find((node) => /显示边栏|Show sidebar/i.test(node.getAttribute("aria-label") || ""));
          label = control ? click(control, action) : "sidebar-already-visible";
        } else if (action === "toggle-shell") {
          label = click(buttons().find((node) => /切换底部面板显示|Toggle bottom panel/i.test(node.getAttribute("aria-label") || "")), action);
        } else if (action === "toggle-right-sidebar") {
          label = click(buttons().find((node) => /显示.*隐藏侧边栏|Show.*hide sidebar/i.test(node.getAttribute("aria-label") || "")), action);
        } else if (action === "back-to-app") {
          label = click(
            [...document.querySelectorAll('button, a, [role="button"]')]
              .filter(visible)
              .find((node) => /返回应用|Back to app/i.test(text(node))),
            action,
          );
        } else if (action === "history-back") {
          history.back();
          label = "history-back";
        } else if (action === "open-plugins") {
          label = click(buttons().find((node) => /^(插件|Plugins)$/.test(text(node))), action);
        } else if (action === "home-chat" || action === "home-work") {
          const wanted = action === "home-chat" ? "Chat" : "Work";
          const group = document.querySelector('[role="group"][aria-label="Composer mode"]');
          label = click([...group?.querySelectorAll("button") || []].find((node) => text(node) === wanted), action);
        }
        await wait(900);
        return { action, label, href: location.href };
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (actionResult.exceptionDetails) {
      throw new Error(actionResult.exceptionDetails.exception?.description || `演示动作失败：${action}`);
    }
    actionResults.push(actionResult.result.value);
  }
  for (const taskTitle of options.taskTitles) {
    const point = await clickVisibleControl(
      `(() => {
        const nodes = [...document.querySelectorAll('button, a, [role="button"], [role="menuitem"], span, div')];
        const value = (node) => (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim();
        return nodes.find((node) => value(node) === ${JSON.stringify(taskTitle)}) ||
          nodes.find((node) => value(node).includes(${JSON.stringify(taskTitle)}));
      })()`,
      `task:${taskTitle}`,
    );
    await new Promise((resolve) => setTimeout(resolve, 700));
    actionResults.push({ action: "task-title", label: point.text, href: "app://-/index.html" });
  }
  const controls = options.inspect ? await client.send("Runtime.evaluate", {
    expression: `(() => [...document.querySelectorAll("button")]
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
      })
      .map((node, index) => ({
        index,
        text: (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 120),
        aria: node.getAttribute("aria-label") || "",
        expanded: node.getAttribute("aria-expanded") || "",
        state: node.getAttribute("data-state") || "",
        pressed: node.getAttribute("aria-pressed") || "",
        testid: node.getAttribute("data-testid") || ""
      }))
      .filter((item) => item.text || item.aria)
      .slice(0, 160))()`,
    returnByValue: true,
  }) : null;
  const visualStyles = options.inspect ? await client.send("Runtime.evaluate", {
    expression: `(() => {
      const describe = (node) => {
        if (!node) return null;
        const style = getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        const opacityAncestors = [];
        for (let current = node; current; current = current.parentElement) {
          const opacity = getComputedStyle(current).opacity;
          if (opacity !== "1") opacityAncestors.push({
            tag: current.tagName,
            className: String(current.className || "").slice(0, 120),
            opacity
          });
        }
        return {
          tag: node.tagName,
          className: String(node.className || "").slice(0, 180),
          opacity: style.opacity,
          color: style.color,
          textFillColor: style.webkitTextFillColor,
          background: style.background,
          zIndex: style.zIndex,
          visibility: style.visibility,
          display: style.display,
          opacityAncestors,
          rect: [rect.x, rect.y, rect.width, rect.height]
        };
      };
      const ancestry = (node, limit = 7) => {
        const result = [];
        for (let current = node; current && result.length < limit; current = current.parentElement) {
          const style = getComputedStyle(current);
          const rect = current.getBoundingClientRect();
          result.push({
            tag: current.tagName,
            role: current.getAttribute("role") || "",
            aria: current.getAttribute("aria-label") || "",
            testid: current.getAttribute("data-testid") || "",
            className: String(current.className || "").slice(0, 180),
            text: (current.innerText || current.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 100),
            color: style.color,
            backgroundColor: style.backgroundColor,
            backgroundImage: style.backgroundImage,
            borderColor: style.borderColor,
            boxShadow: style.boxShadow,
            rect: [rect.x, rect.y, rect.width, rect.height],
          });
        }
        return result;
      };
      const visibleButtonByText = (pattern) => [...document.querySelectorAll("button")].find((node) => {
        const rect = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        const text = (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim();
        return rect.width > 0 && rect.height > 0 &&
          style.visibility !== "hidden" && style.display !== "none" && pattern.test(text);
      });
      const pointLayers = (x, y) => document.elementsFromPoint(x, y)
        .slice(0, 18)
        .map((node) => {
          const item = ancestry(node, 1)[0];
          const before = getComputedStyle(node, "::before");
          const after = getComputedStyle(node, "::after");
          return {
            ...item,
            before: {
              content: before.content,
              opacity: before.opacity,
              backgroundColor: before.backgroundColor,
              backgroundImage: before.backgroundImage,
            },
            after: {
              content: after.content,
              opacity: after.opacity,
              backgroundColor: after.backgroundColor,
              backgroundImage: after.backgroundImage,
            },
          };
        });
      const rectInfo = (node) => {
        if (!node) return null;
        const rect = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return {
          tag: node.tagName,
          text: (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 120),
          aria: node.getAttribute("aria-label") || "",
          className: String(node.className || "").slice(0, 180),
          rect: [rect.x, rect.y, rect.width, rect.height],
          position: style.position,
          display: style.display,
          visibility: style.visibility,
          zIndex: style.zIndex,
          pointerEvents: style.pointerEvents,
        };
      };
      const hitInfo = (node) => {
        const item = rectInfo(node);
        if (!node || !item) return item;
        const [x, y, width, height] = item.rect;
        const centerX = Math.max(0, Math.min(innerWidth - 1, x + width / 2));
        const centerY = Math.max(0, Math.min(innerHeight - 1, y + height / 2));
        const hit = width > 0 && height > 0 && centerY >= 0 && centerY < innerHeight
          ? document.elementFromPoint(centerX, centerY)
          : null;
        return {
          ...item,
          center: [centerX, centerY],
          inViewport: x + width > 0 && x < innerWidth && y + height > 0 && y < innerHeight,
          centerHit: Boolean(hit && (hit === node || node.contains(hit))),
          hitTag: hit?.tagName || "",
          hitClass: String(hit?.className || "").slice(0, 140),
          hitText: (hit?.innerText || hit?.textContent || "").replace(/\s+/g, " ").trim().slice(0, 120),
        };
      };
      const overlapArea = (leftNode, rightNode) => {
        if (!leftNode || !rightNode) return 0;
        const left = leftNode.getBoundingClientRect();
        const right = rightNode.getBoundingClientRect();
        const width = Math.max(0, Math.min(left.right, right.right) - Math.max(left.left, right.left));
        const height = Math.max(0, Math.min(left.bottom, right.bottom) - Math.max(left.top, right.top));
        return Math.round(width * height * 100) / 100;
      };
      return {
        ribbonText: document.querySelector("#codex-dream-skin-chrome .elysia-ribbon")?.textContent?.trim() || "",
        ribbonHtml: document.querySelector("#codex-dream-skin-chrome .elysia-ribbon")?.outerHTML || "",
        ribbonSpanStyle: (() => {
          const element = document.querySelector("#codex-dream-skin-chrome .elysia-ribbon span");
          if (!element) return null;
          const style = getComputedStyle(element);
          return {
            fontSize: style.fontSize,
            display: style.display,
            afterContent: getComputedStyle(element, "::after").content,
            afterFontSize: getComputedStyle(element, "::after").fontSize,
          };
        })(),
        colorAudit: (() => {
          const suspiciousPink = (value) => {
            const channels = [...String(value || "").matchAll(/rgba?\\(\\s*(\\d+)\\D+(\\d+)\\D+(\\d+)/g)];
            return channels.some((match) => {
              const red = Number(match[1]);
              const green = Number(match[2]);
              const blue = Number(match[3]);
              return red >= 150 && blue >= 90 && red - green >= 34 && blue - green >= 18;
            });
          };
          return [...document.querySelectorAll("body *")]
            .filter((node) => {
              const rect = node.getBoundingClientRect();
              const style = getComputedStyle(node);
              return rect.width > 0 && rect.height > 0 &&
                style.visibility !== "hidden" && style.display !== "none" &&
                [style.color, style.backgroundImage, style.backgroundColor, style.borderColor, style.boxShadow]
                  .some(suspiciousPink);
            })
            .slice(0, 100)
            .map((node) => {
              const style = getComputedStyle(node);
              return {
                tag: node.tagName,
                role: node.getAttribute("role") || "",
                aria: node.getAttribute("aria-label") || "",
                className: String(node.className || "").slice(0, 180),
                text: (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 100),
                color: style.color,
                backgroundColor: style.backgroundColor,
                backgroundImage: style.backgroundImage,
                borderColor: style.borderColor,
                boxShadow: style.boxShadow,
              };
            });
        })(),
        motionAudit: (() => {
          const root = document.querySelector('[role="main"].dream-skin-home');
          if (!root) return [];
          return [root, ...root.querySelectorAll("*")]
            .filter((node) => {
              const rect = node.getBoundingClientRect();
              const style = getComputedStyle(node);
              return rect.width > 0 && rect.height > 0 &&
                style.visibility !== "hidden" && style.display !== "none" &&
                (style.animationName !== "none" || style.transitionDuration !== "0s");
            })
            .map((node) => {
              const style = getComputedStyle(node);
              return {
                tag: node.tagName,
                className: String(node.className || "").slice(0, 180),
                animationName: style.animationName,
                animationDuration: style.animationDuration,
                transitionDuration: style.transitionDuration,
              };
            })
            .slice(0, 100);
        })(),
        title: describe(document.querySelector('[data-feature="game-source"]')),
        titleText: describe(document.querySelector('[data-feature="game-source"] span')),
        suggestions: describe(document.querySelector('.group\\\\/home-suggestions')),
        suggestionButton: describe(document.querySelector('.group\\\\/home-suggestions button')),
        suggestionLabel: describe(document.querySelector('.group\\\\/home-suggestions button span:last-child')),
        composer: describe(document.querySelector('.composer-surface-chrome')),
        video: describe(document.querySelector('.dream-skin-video-wallpaper')),
        home: describe(document.querySelector('[role="main"].dream-skin-home')),
        homeParent: describe(document.querySelector('[role="main"].dream-skin-home')?.parentElement),
        videoParent: describe(document.querySelector('.dream-skin-video-wallpaper')?.parentElement),
        homeLayout: (() => {
          const home = document.querySelector('[role="main"].dream-skin-home');
          if (!home) return null;
          const title = [...home.querySelectorAll('[data-feature="game-source"], h1, [class*="heading-xl"]')]
            .find((node) => {
              const rect = node.getBoundingClientRect();
              const style = getComputedStyle(node);
              return rect.width > 0 && rect.height > 0 &&
                style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) > 0;
            });
          const suggestions = home.querySelector('.group\\\\/home-suggestions');
          const composer = home.querySelector('.composer-surface-chrome');
          const editor = composer?.querySelector('[contenteditable="true"], textarea');
          const cards = [...(suggestions?.querySelectorAll('button') || [])]
            .filter((node) => {
              const rect = node.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            });
          const composerButtons = [...(composer?.querySelectorAll('button') || [])]
            .filter((node) => {
              const rect = node.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            });
          return {
            viewport: [innerWidth, innerHeight],
            documentOverflowX: Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth || 0) - innerWidth,
            home: rectInfo(home),
            directChildren: [...home.children].map(rectInfo),
            childTree: [...home.children].map((node) => ({
              node: rectInfo(node),
              children: [...node.children].map((child) => ({
                node: rectInfo(child),
                children: [...child.children].map(rectInfo),
              })),
            })),
            title: hitInfo(title),
            titleAncestry: ancestry(title, 8),
            suggestions: rectInfo(suggestions),
            cards: cards.map(hitInfo),
            composer: rectInfo(composer),
            editor: hitInfo(editor),
            composerButtons: composerButtons.map(hitInfo),
            overlaps: {
              titleSuggestions: overlapArea(title, suggestions),
              titleComposer: overlapArea(title, composer),
              suggestionsComposer: overlapArea(suggestions, composer),
            },
          };
        })(),
        fullAccessButtonLayers: ancestry(visibleButtonByText(/^(完全访问|Full access)$/i)),
        projectButtonLayers: ancestry(visibleButtonByText(/^(项目|Project|Codex)$/i)),
        addContentButtonLayers: ancestry(
          document.querySelector('button[aria-label*="添加文件"], button[aria-label*="添加内容"], button[aria-label*="Add files"], button[aria-label*="Add content"]')
        ),
        shellStripLayers: ancestry(document.querySelector('[data-app-shell-tab-strip-controller="bottom"]')),
        shellTabLayers: ancestry(document.querySelector('[data-app-shell-tab-controller="bottom"] > [role="button"]')),
        shellButtons: [...(document.querySelector('[data-app-shell-focus-area="bottom-panel"]')?.querySelectorAll("button") || [])]
          .slice(0, 20)
          .map((node) => ({
            aria: node.getAttribute("aria-label") || "",
            title: node.getAttribute("title") || "",
            text: (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim(),
            layers: ancestry(node, 4),
          })),
        terminalLayers: ancestry(document.querySelector('[data-codex-terminal="true"][data-codex-xterm="true"]')),
        taskMainLayers: ancestry(document.querySelector("main.main-surface"), 8),
        centerPointLayers: pointLayers(Math.round(innerWidth * .58), Math.round(innerHeight * .52)),
        titleLayers: (() => {
          const node = document.querySelector('[data-feature="game-source"]');
          if (!node) return [];
          const rect = node.getBoundingClientRect();
          return document.elementsFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
            .slice(0, 12)
            .map((item) => ({
              tag: item.tagName,
              id: item.id || "",
              className: String(item.className || "").slice(0, 140),
              opacity: getComputedStyle(item).opacity,
              zIndex: getComputedStyle(item).zIndex,
              background: getComputedStyle(item).backgroundColor
            }));
        })()
      };
    })()`,
    returnByValue: true,
  }) : null;
  const metadata = await client.send("Runtime.evaluate", {
    expression: `(() => {
      const root = document.documentElement;
      const rootStyle = root.style;
      const video = document.querySelector("#codex-dream-skin-video");
      const chrome = document.querySelector("#codex-dream-skin-chrome");
      const assetVariables = [
        "--dream-skin-art",
        "--elysia-chibi-art",
        "--elysia-shell-pixel-art",
        "--elysia-work-root-art",
        "--elysia-work-create-art",
        "--elysia-work-research-art",
        "--elysia-work-automation-art",
        "--elysia-codex-capabilities-art",
        "--elysia-cursor-art"
      ];
      const paletteVariables = [
        "--ds-bg",
        "--ds-panel",
        "--ds-panel-2",
        "--ds-green",
        "--ds-lime",
        "--ds-cyan",
        "--ds-purple",
        "--ds-text",
        "--ds-muted",
        "--ds-line",
        "--elysia-ink",
        "--elysia-muted",
        "--elysia-pink",
        "--elysia-cyan",
        "--elysia-violet",
        "--elysia-line"
      ];
      return {
        version: document.getElementById("codex-dream-skin-style")?.dataset.dreamSkinVersion || "",
        theme: root.dataset.dreamTheme || "",
        product: root.dataset.dreamProductMode || "",
        home: root.dataset.dreamHomeMode || "",
        performance: root.dataset.dreamPerformance || "",
        power: root.dataset.dreamPower || "",
        viewport: [innerWidth, innerHeight],
        runtime: {
          present: Boolean(window.__CODEX_DREAM_SKIN_STATE__),
          rootClass: root.className,
          styleCount: document.querySelectorAll("#codex-dream-skin-style").length,
          chromeCount: document.querySelectorAll("#codex-dream-skin-chrome").length,
          chromeClass: chrome?.className || "",
          ribbon: chrome?.querySelector(".elysia-ribbon")?.textContent?.trim() || "",
          videoCount: document.querySelectorAll("#codex-dream-skin-video").length,
          videoSrc: video?.currentSrc || video?.src || "",
          videoVisible: Boolean(video && getComputedStyle(video).display !== "none"),
          cursorCount: document.querySelectorAll("#codex-dream-skin-cursor").length,
          ownedCount: document.querySelectorAll("[data-dream-owned]").length,
          workBackCount: document.querySelectorAll('[data-dream-work-back-wrapper="true"]').length,
          assetVariables: Object.fromEntries(
            assetVariables.map((name) => [name, rootStyle.getPropertyValue(name)])
          ),
          paletteVariables: Object.fromEntries(
            paletteVariables.map((name) => [name, rootStyle.getPropertyValue(name)])
          )
        }
      };
    })()`,
    returnByValue: true,
  });
  // Keep the interactive mascot cursor away from headers, cards and controls
  // so a showcase image cannot mistake it for an overlapping UI element.
  const [viewportWidth, viewportHeight] = metadata.result.value.viewport;
  await client.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: Math.max(1, viewportWidth - 1),
    y: Math.max(1, viewportHeight - 1),
    buttons: 0,
  });
  await new Promise((resolve) => setTimeout(resolve, 140));
  if (options.screenshot) {
    const image = await client.send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: false,
    });
    await fs.mkdir(path.dirname(options.output), { recursive: true });
    await fs.writeFile(options.output, Buffer.from(image.data, "base64"));
  }
  console.log(JSON.stringify({
    output: options.output,
    actions: actionResults,
    ...metadata.result.value,
    ...(controls ? { controls: controls.result.value, visualStyles: visualStyles.result.value } : {}),
  }, null, 2));
} finally {
  if (options.width !== null) {
    await client.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  }
  client.close();
}
