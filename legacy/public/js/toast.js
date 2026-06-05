// 右上角轻提示（Toast）。成功/错误/信息/警告，3 秒后自动消失。
const ICONS = { success: '✓', error: '✕', info: 'ℹ', warning: '!' };

export function toast(message, type = 'info', timeout = 3000) {
  const stack = document.getElementById('toastStack');
  if (!stack) return;

  const t = document.createElement('div');
  t.className = `toast ${type}`;

  const icon = document.createElement('span');
  icon.className = 't-icon';
  icon.textContent = ICONS[type] || ICONS.info;

  const text = document.createElement('span');
  text.textContent = message;

  t.append(icon, text);
  stack.appendChild(t);

  setTimeout(() => {
    t.classList.add('leaving');
    setTimeout(() => t.remove(), 260);
  }, timeout);
}
