'use strict';

// 只接收工具箱自己注入的顶层页面事件，不接收页面提供的通知文案。
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== 'ds-reply-done' || sender.id !== chrome.runtime.id || sender.frameId !== 0
      || !sender.tab || sender.origin !== 'https://chat.deepseek.com') return;
  showReminder(sender.tab.id).catch(error => console.warn('[DS Toolbox] 无法显示通知', error));
});

async function showReminder(tabId) {
  const state = await chrome.storage.local.get('deepseek_notify_done');
  if (state.deepseek_notify_done !== true || !await chrome.permissions.contains({permissions: ['notifications']})) return;
  await chrome.notifications.create(`reply-${tabId}`, {
    type: 'basic', iconUrl: 'icons/128.png', title: 'DeepSeek', message: '回复已完成',
  });
}

chrome.permissions.onRemoved.addListener(({permissions}) => {
  if (permissions?.includes('notifications')) chrome.storage.local.set({deepseek_notify_done: false});
});
