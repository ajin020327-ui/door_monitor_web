// 设置页：数据库配置保存 + 测试连接。
import { apiPost } from './api.js';

export function initSettings() {
  const configForm = document.getElementById('configForm');
  if (!configForm) return; // 不在设置页

  const configMessage = document.getElementById('configMessage');
  const testBtn = document.getElementById('testConnection');

  function flash(text, cls) {
    if (!configMessage) return;
    configMessage.textContent = text;
    configMessage.className = cls || '';
    if (text) {
      setTimeout(() => { configMessage.textContent = ''; configMessage.className = ''; }, 3000);
    }
  }

  function readConfig() {
    return Object.fromEntries(new FormData(configForm).entries());
  }

  // 保存配置
  configForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const result = await apiPost('/save-config', readConfig());
      flash(result.success ? '配置保存成功!' : '配置保存失败!', result.success ? 'success' : 'error');
    } catch (error) {
      flash('保存过程中发生错误!', 'error');
    }
  });

  // 测试连接
  if (testBtn) {
    testBtn.addEventListener('click', async () => {
      testBtn.disabled = true;
      if (configMessage) { configMessage.textContent = '测试连接中...'; configMessage.className = ''; }
      try {
        const result = await apiPost('/test-connection', readConfig());
        testBtn.disabled = false;
        flash(result.success ? '数据库连接成功!' : `连接失败: ${result.error}`, result.success ? 'success' : 'error');
      } catch (error) {
        testBtn.disabled = false;
        flash('测试连接失败: 网络错误', 'error');
      }
    });
  }
}
