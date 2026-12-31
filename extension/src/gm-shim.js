/**
 * GM_* → chrome.* 兼容层（仅扩展构建时注入）
 *
 * 通过 esbuild 的 inject 功能，把 deepseektool.user.js 中的自由变量
 * GM_getValue / GM_setValue / GM_addStyle / GM_registerMenuCommand
 * 绑定到本模块。源码本身保持 userscript 原样，不做任何替换。
 *
 * 存储策略：启动时一次性读取 chrome.storage.local 全量数据到内存，
 * 之后 GM_getValue 保持同步语义（现有 20+ 处顶层读取无需改成 await）。
 */

const storageCache = Object.create(null);
let storageLoaded = false;
let restoring = false;

// 同键快速连续写入时，区分已确认值和仍在等待回执的本地值。
const confirmed = Object.create(null);
const pendingLocalWrites = new Map();
function update(cache, key, value) {
  if (value === undefined) delete cache[key];
  else cache[key] = value;
}
let storageSyncInstalled = false;

function serialize(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function installStorageSync() {
  if (storageSyncInstalled) return;
  storageSyncInstalled = true;

  try {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;

      const changedKeys = [];
      for (const [key, change] of Object.entries(changes)) {
        const next = change.newValue;
        update(confirmed, key, next);
        const queue = pendingLocalWrites.get(key);
        // onChanged 的实际落盘顺序比 Promise 回执可靠。已收到事件的写入不再二次确认。
        const serialized = serialize(next);
        const echo = queue?.find(item => !item.observed && item.serialized === serialized);
        if (echo) {
          echo.observed = true;
          if (queue.at(-1) !== echo || serialize(storageCache[key]) === serialized) continue;
        }
        if (serialize(storageCache[key]) === serialized) continue;
        update(storageCache, key, next);
        changedKeys.push(key);
      }

      if (!changedKeys.length) return;
      document.dispatchEvent(new CustomEvent('ds-storage-changed', {
        detail: { keys: changedKeys },
      }));
    });
  } catch (err) {
    console.warn('[DS Toolbox] 无法监听存储变化，跨标签同步已停用:', err);
  }
}

/** 在执行业务脚本之前调用；返回是否成功读到持久化设置。 */
export async function preloadStorage() {
  if (storageLoaded) return true;
  installStorageSync();
  try {
    const all = await chrome.storage.local.get(null);
    Object.assign(confirmed, all);
    Object.assign(storageCache, all);
    storageLoaded = true;
    return true;
  } catch (err) {
    // 存储不可用时不能让整个扩展停摆：业务脚本继续用默认值运行，
    // 本页内的 GM_setValue 仍会更新内存缓存，只是无法持久化。
    console.warn('[DS Toolbox] 读取存储失败，本次以默认设置运行:', err);
    return false;
  }
}

export function GM_getValue(key, fallback) {
  return Object.prototype.hasOwnProperty.call(storageCache, key)
    ? storageCache[key]
    : fallback;
}

function reportStorageError() {
  document.dispatchEvent(new CustomEvent('ds-storage-error'));
}

export function GM_setValue(key, value) {
  if (restoring) return;
  if (!storageLoaded) {
    // 读取失败时保留本页临时状态，绝不以默认值覆盖未知存储。
    storageCache[key] = value;
    reportStorageError();
    return;
  }
  const queue = pendingLocalWrites.get(key) || [];
  const item = { value, serialized: serialize(value) };
  queue.push(item);
  pendingLocalWrites.set(key, queue);
  storageCache[key] = value;
  const settle = failed => {
    // 回执可能乱序，只按提交顺序推进已确认值；仍有后续写入时保留乐观缓存。
    item.failed = failed;
    while (queue.length && queue[0].failed !== undefined) {
      const head = queue.shift();
      if (!head.failed && !head.observed) update(confirmed, key, head.value);
    }
    if (queue.length) return;
    pendingLocalWrites.delete(key);
    if (serialize(storageCache[key]) !== serialize(confirmed[key])) {
      update(storageCache, key, confirmed[key]);
      restoring = true;
      try {
        document.dispatchEvent(new CustomEvent('ds-storage-changed', { detail: { keys: [key] } }));
      } finally { restoring = false; }
      reportStorageError();
    }
  };
  try {
    chrome.storage.local.set({ [key]: value }).then(() => settle(false), () => settle(true));
  } catch {
    queueMicrotask(() => settle(true));
  }
}

export function GM_addStyle(css) {
  const style = document.createElement('style');
  style.textContent = css;
  (document.head || document.documentElement).appendChild(style);
  return style;
}

/* ==================== 菜单命令 → popup 消息 ==================== */

const commands = [];
let listenerInstalled = false;

export function GM_registerMenuCommand(name, fn) {
  commands.push({ name, fn });
  installMessageListener();
}

function installMessageListener() {
  if (listenerInstalled) return;
  listenerInstalled = true;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || message.type !== 'ds-toolbox') return;

    // popup 用来探测 content script 是否已注入：能收到 ping 就说明业务脚本已执行到菜单注册阶段。
    // 这样扩展安装/重载后打开旧标签页时，popup 可以自动刷新而不是让用户手动刷新。
    if (message.action === 'ping') {
      sendResponse({ ok: true });
      return;
    }

    const fn = findCommand(message.action);
    if (!fn) {
      sendResponse({ ok: false, error: 'command-not-ready' });
      return;
    }
    try {
      fn();
      sendResponse({ ok: true });
    } catch (err) {
      console.error('[DS Toolbox] 菜单命令执行失败:', message.action, err);
      sendResponse({ ok: false, error: String(err) });
    }
  });
}

function findCommand(action) {
  // 按名称匹配，避免依赖 GM_registerMenuCommand 的注册顺序；
  // 名称兜底用顺序，防止未来文案调整导致 popup 失效。
  if (action === 'open-panel') {
    const byName = commands.find((c) => c.name.includes('设置'));
    return (byName || commands[0])?.fn;
  }
  if (action === 'export-chat') {
    const byName = commands.find((c) => c.name.includes('导出'));
    return (byName || commands[1])?.fn;
  }
  return null;
}
