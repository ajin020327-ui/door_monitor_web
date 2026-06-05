// 统一的 fetch 封装。
// 约定：受保护接口未登录时后端会 302 重定向到 /login；这里统一拦截并跳转。
// 后端 API 一律返回 { success, ... }（错误也是 HTTP 200，由服务端 errorHandler 兜底）。

// 命中重定向时跳转登录页，并返回一个永不 resolve 的 Promise：
// 调用方的 await 会就此挂起，浏览器随即导航离开，避免在卸载途中再走错误分支。
function redirectToLogin() {
  window.location.href = '/login';
  throw new Error('AUTH_REDIRECT');
}

// GET：带 cookie，禁用缓存（用户组/收费类型等下拉需要实时）
export async function apiGet(url) {
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
      Expires: '0'
    }
  });
  if (res.redirected) return redirectToLogin();
  return res.json();
}

// POST JSON
export async function apiPost(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (res.redirected) return redirectToLogin();
  return res.json();
}

// POST 表单（文件上传，不设置 Content-Type，交给浏览器带 boundary）
export async function apiPostForm(url, formData) {
  const res = await fetch(url, { method: 'POST', credentials: 'include', body: formData });
  if (res.redirected) return redirectToLogin();
  return res.json();
}

// CSV 导出：用当前查询字段拼一个隐藏表单 POST 提交，触发浏览器下载。
export function submitDownload(action, fields) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = action;
  form.style.display = 'none';
  Object.entries(fields).forEach(([name, value]) => {
    if (value) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = name;
      input.value = value;
      form.appendChild(input);
    }
  });
  document.body.appendChild(form);
  form.submit();
  document.body.removeChild(form);
}

// 表单 -> 普通对象（用于把查询表单转成 JSON body / 导出字段）
export function formToObject(form) {
  const obj = {};
  new FormData(form).forEach((value, key) => { obj[key] = value; });
  return obj;
}
