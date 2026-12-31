'use strict';

const TARGET_ORIGIN = 'https://chat.deepseek.com';
const PING_TIMEOUT = 800;
const MAX_ATTEMPTS = 4;
const POLL_INTERVAL = 300;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function isTargetTab(tab) {
  if (!tab?.url) return false;
  try {
    return new URL(tab.url).origin === TARGET_ORIGIN;
  } catch {
    return false;
  }
}

// Chrome 适配器不读写 DOM。预览与扩展沿用同一个普通脚本入口。
function createTabService(api) {
  const installed = Boolean(api?.runtime?.id && api.tabs?.query);
  const tabs = api?.tabs;

  async function currentTab() {
    if (!installed) return null;
    const [tab] = await tabs.query({ active: true, currentWindow: true });
    return isTargetTab(tab) ? tab : null;
  }

  function ping(tabId) {
    return new Promise((resolve) => {
      let settled = false;
      let timer;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };
      timer = setTimeout(() => finish(false), PING_TIMEOUT);
      try {
        tabs.sendMessage(tabId, { type: 'ds-toolbox', action: 'ping' }, (response) => {
          if (api.runtime.lastError) {
            finish(false);
            return;
          }
          finish(Boolean(response?.ok));
        });
      } catch {
        finish(false);
      }
    });
  }

  // 扩展重载前打开的页面可能尚未注入脚本。仅刷新一次，等旧文档卸载后再探测。
  async function ensureReady(id, onRefresh) {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      if (await ping(id)) return;
      if (!attempt) onRefresh();
      if (attempt + 1 < MAX_ATTEMPTS) await delay(POLL_INTERVAL);
    }
    throw new Error('页面未就绪，请手动刷新 DeepSeek 后重试');
  }

  async function connect(onRefresh, onTab) {
    const tab = await currentTab();
    onTab(Boolean(tab));
    if (!tab) return false;
    await ensureReady(tab.id, onRefresh);
    return true;
  }

  async function command(action, onRefresh) {
    const tab = await currentTab();
    if (!tab) throw new Error('当前不在 DeepSeek 对话页');
    await ensureReady(tab.id, onRefresh);
    let response;
    try {
      response = await tabs.sendMessage(tab.id, { type: 'ds-toolbox', action });
    } catch {
      throw new Error('页面未就绪，请手动刷新 DeepSeek 后重试');
    }
    if (!response?.ok) {
      throw new Error(response?.error === 'command-not-ready'
        ? '扩展仍在初始化，请稍后重试'
        : '操作未完成，请刷新后重试');
    }
  }

  return { version: api?.runtime?.getManifest?.()?.version, connect, command };
}

function createPopupView(doc) {
  const status = doc.getElementById('status');
  const open = doc.getElementById('open-deepseek');
  const actions = doc.getElementById('actions-card');
  const settings = doc.getElementById('open-panel');
  const download = doc.getElementById('export-chat');

  return {
    bind(version, dispatch) {
      doc.getElementById('version').textContent = version ? `v${version}` : '预览';
      settings.addEventListener('click', () => dispatch('open-panel'));
      download.addEventListener('click', () => dispatch('export-chat'));
    },
    render({ ready, busy, text, tone, onDeepSeek }) {
      open.hidden = onDeepSeek !== false;
      status.textContent = text;
      status.dataset.tone = tone;
      status.setAttribute('aria-busy', String(tone === 'busy'));
      actions.hidden = !ready;
      doc.getElementById('notifications').hidden = !ready;
      settings.disabled = download.disabled = !ready || busy;
    },
  };
}

function startPopup(service, view, close) {
  let onDeepSeek = null;
  let ready = false;
  let busy = false;
  const show = (text, tone = 'busy') => view.render({ ready, busy, text, tone, onDeepSeek });
  const refreshing = () => show('页面未就绪，正在重试…');

  async function dispatch(action) {
    const connecting = action === 'connect';
    if (busy) return;
    if (!connecting && !ready) return;
    busy = true;
    try {
      if (connecting) {
        show('正在检测当前页面…');
        ready = await service.connect(refreshing, matched => { onDeepSeek = matched; });
        busy = false;
        show(ready ? '已在当前页面启用' : '当前页面不支持', ready ? 'ok' : 'warn');
      } else {
        show('正在处理…');
        await service.command(action, refreshing);
        show(action === 'open-panel' ? '已打开设置' : '已开始导出', 'ok');
        setTimeout(close, 240);
      }
    } catch (error) {
      busy = false;
      show(error.message, 'error');
    }
  }

  view.bind(service.version, dispatch);
  return dispatch('connect');
}

// 可选权限必须由扩展页的手势直接申请，不能从网页内容脚本发起。
async function bindReminder(api, doc) {
  if (!api?.permissions || !api.storage?.local) return;
  const box = doc.getElementById('notify-done');
  const note = doc.getElementById('reminder-note');
  const permission = { permissions: ['notifications'] };
  const key = 'deepseek_notify_done';
  const state = await api.storage.local.get(key);
  box.checked = state[key] === true && await api.permissions.contains(permission);
  doc.getElementById('reminder').hidden = false;
  box.addEventListener('change', async () => {
    box.disabled = true;
    note.textContent = '';
    const requested = box.checked;
    try {
      box.checked = requested && await api.permissions.request(permission);
      await api.storage.local.set({ [key]: box.checked });
      if (requested && !box.checked) note.textContent = '未授权通知，提醒保持关闭';
    } catch {
      box.checked = !requested;
      note.textContent = '提醒设置未保存，请重试';
    } finally { box.disabled = false; }
  });
}

bindReminder(globalThis.chrome, document).catch(error => console.warn('[DS Toolbox] 无法读取通知设置', error));
startPopup(
  createTabService(globalThis.chrome),
  createPopupView(document),
  () => window.close(),
);
