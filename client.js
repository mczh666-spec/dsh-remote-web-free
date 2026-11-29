// dsh-remote-web-free — browser half (hand-written bundle, no build)
//
// Renders a "Remote Access (Free)" settings page section and a sidebar
// footer action. Talks to the host half through same-origin
// /dsh-remote-free/* HTTP routes.

window.__ModuleLoader__.load({
  id: 'dsh-remote-web-free',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useCallback } = React;

    const API_PREFIX = '/dsh-remote-free';

    // ── Theme helpers ────────────────────────────────────────────────────────
    function isDark() {
      if (document.body.hasAttribute('data-ds-dark-theme')) return true;
      if (document.documentElement.style.colorScheme === 'dark') return true;
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }

    // ── Styles (scoped to our plugin root) ───────────────────────────────────
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-plugin', 'dsh-remote-web-free');
    styleEl.textContent = [
      '.drwf-panel{',
      '  color-scheme:light;',
      '  --drwf-bg:#ffffff;',
      '  --drwf-surface:#f6f8fa;',
      '  --drwf-fg:#1f2328;',
      '  --drwf-muted:#57606a;',
      '  --drwf-border:#d0d7de;',
      '  --drwf-accent:#0969da;',
      '  --drwf-accent-hover:#0550ae;',
      '  --drwf-success:#1a7f37;',
      '  --drwf-warn:#9a6700;',
      '  --drwf-danger:#cf222e;',
      '  font-family:inherit;',
      '  font-size:14px;',
      '  line-height:1.5;',
      '}',
      '.drwf-panel[data-drwf-theme="dark"]{',
      '  color-scheme:dark;',
      '  --drwf-bg:#232324;',
      '  --drwf-surface:#2c2c2e;',
      '  --drwf-fg:#f0f2f5;',
      '  --drwf-muted:#b9bec6;',
      '  --drwf-border:#52565c;',
      '  --drwf-accent:#6ba4ff;',
      '  --drwf-accent-hover:#8ab8ff;',
      '  --drwf-success:#56d364;',
      '  --drwf-warn:#e3b341;',
      '  --drwf-danger:#ff7b72;',
      '}',
      'body[data-ds-dark-theme] .drwf-panel:not([data-drwf-theme]){',
      '  color-scheme:dark;',
      '  --drwf-bg:#232324;',
      '  --drwf-surface:#2c2c2e;',
      '  --drwf-fg:#f0f2f5;',
      '  --drwf-muted:#b9bec6;',
      '  --drwf-border:#52565c;',
      '  --drwf-accent:#6ba4ff;',
      '  --drwf-accent-hover:#8ab8ff;',
      '  --drwf-success:#56d364;',
      '  --drwf-warn:#e3b341;',
      '  --drwf-danger:#ff7b72;',
      '}',
      '.drwf-card{',
      '  background:var(--drwf-surface);',
      '  border:1px solid var(--drwf-border);',
      '  border-radius:12px;',
      '  padding:16px;',
      '  margin-bottom:16px;',
      '  color:var(--drwf-fg);',
      '}',
      '.drwf-title{',
      '  font-size:16px;',
      '  font-weight:600;',
      '  margin:0 0 8px;',
      '}',
      '.drwf-sub{',
      '  color:var(--drwf-muted);',
      '  margin:0 0 16px;',
      '}',
      '.drwf-row{',
      '  display:flex;',
      '  align-items:center;',
      '  justify-content:space-between;',
      '  gap:12px;',
      '  padding:10px 0;',
      '  border-bottom:1px solid var(--drwf-border);',
      '}',
      '.drwf-row:last-child{',
      '  border-bottom:none;',
      '}',
      '.drwf-label{',
      '  color:var(--drwf-muted);',
      '}',
      '.drwf-value{',
      '  font-weight:500;',
      '  word-break:break-all;',
      '}',
      '.drwf-value.drwf-ok{ color:var(--drwf-success); }',
      '.drwf-value.drwf-warn{ color:var(--drwf-warn); }',
      '.drwf-value.drwf-error{ color:var(--drwf-danger); }',
      '.drwf-actions{',
      '  display:flex;',
      '  gap:10px;',
      '  margin-top:16px;',
      '}',
      '.drwf-btn{',
      '  appearance:none;',
      '  border:1px solid var(--drwf-border);',
      '  background:var(--drwf-bg);',
      '  color:var(--drwf-fg);',
      '  border-radius:8px;',
      '  padding:8px 16px;',
      '  font-size:14px;',
      '  cursor:pointer;',
      '  transition:background .15s,border-color .15s;',
      '}',
      '.drwf-btn:hover{',
      '  background:var(--drwf-surface);',
      '  border-color:var(--drwf-accent);',
      '}',
      '.drwf-btn:disabled{',
      '  opacity:.55;',
      '  cursor:not-allowed;',
      '}',
      '.drwf-btn-primary{',
      '  background:var(--drwf-accent);',
      '  border-color:var(--drwf-accent);',
      '  color:#ffffff;',
      '}',
      '.drwf-btn-primary:hover{',
      '  background:var(--drwf-accent-hover);',
      '  border-color:var(--drwf-accent-hover);',
      '}',
      '.drwf-btn-danger{',
      '  background:var(--drwf-danger);',
      '  border-color:var(--drwf-danger);',
      '  color:#ffffff;',
      '}',
      '.drwf-url{',
      '  display:flex;',
      '  gap:8px;',
      '  align-items:center;',
      '}',
      '.drwf-url input{',
      '  flex:1;',
      '  background:var(--drwf-bg);',
      '  color:var(--drwf-fg);',
      '  border:1px solid var(--drwf-border);',
      '  border-radius:6px;',
      '  padding:6px 10px;',
      '  font-family:inherit;',
      '  font-size:13px;',
      '}',
      '.drwf-help{',
      '  margin-top:16px;',
      '  padding:12px;',
      '  background:var(--drwf-bg);',
      '  border:1px solid var(--drwf-border);',
      '  border-radius:8px;',
      '}',
      '.drwf-help ol{',
      '  margin:8px 0 0 18px;',
      '  padding:0;',
      '  color:var(--drwf-muted);',
      '}',
      '.drwf-help li{',
      '  margin-bottom:6px;',
      '}',
      '.drwf-footer-toggle{',
      '  display:flex;',
      '  align-items:center;',
      '  justify-content:space-between;',
      '  width:100%;',
      '  margin-top:10px;',
      '  padding:9px 12px;',
      '  border-radius:10px;',
      '  color:var(--drwf-fg);',
      '  background:rgba(9,105,218,.14);',
      '  border:1px solid rgba(9,105,218,.28);',
      '  cursor:pointer;',
      '  font-size:13px;',
      '  font-weight:500;',
      '  transition:background .18s,border-color .18s,box-shadow .18s,transform .1s;',
      '  box-shadow:0 1px 2px rgba(0,0,0,.06);',
      '}',
      '.drwf-footer-toggle:hover{',
      '  background:rgba(9,105,218,.22);',
      '  border-color:rgba(9,105,218,.42);',
      '  box-shadow:0 2px 6px rgba(9,105,218,.12);',
      '}',
      '.drwf-footer-toggle:active{',
      '  transform:scale(.97);',
      '}',
      '.drwf-footer-toggle:disabled{',
      '  opacity:.55;',
      '  cursor:not-allowed;',
      '}',
      '.drwf-footer-toggle-left{',
      '  display:flex;',
      '  align-items:center;',
      '  gap:9px;',
      '}',
      '.drwf-footer-icon{',
      '  width:17px;',
      '  height:17px;',
      '  color:var(--drwf-accent);',
      '  flex-shrink:0;',
      '}',
      '.drwf-footer-status{',
      '  font-size:11px;',
      '  font-weight:600;',
      '  padding:2px 8px;',
      '  border-radius:10px;',
      '  background:rgba(9,105,218,.18);',
      '  color:var(--drwf-accent);',
      '  transition:background .18s,color .18s;',
      '}',
      '.drwf-footer-status.on{',
      '  background:rgba(86,211,100,.22);',
      '  color:var(--drwf-success);',
      '}'
    ].join('\n');
    document.head.appendChild(styleEl);

    // ── Components ───────────────────────────────────────────────────────────

    function StatusBadge({ ok, text }) {
      const className = ok ? 'drwf-value drwf-ok' : 'drwf-value drwf-warn';
      return h('span', { className }, ok ? '✓ ' + text : '• ' + text);
    }

    function RemoteAccessPanel() {
      const [status, setStatus] = useState(null);
      const [loading, setLoading] = useState(false);
      const [theme, setTheme] = useState(isDark() ? 'dark' : 'light');

      const fetchStatus = useCallback(async () => {
        try {
          const res = await fetch(`${API_PREFIX}/status`);
          const data = await res.json();
          setStatus(data);
        } catch (e) {
          setStatus({ error: e.message });
        }
      }, []);

      useEffect(() => {
        fetchStatus();
        const id = setInterval(fetchStatus, 3000);
        return () => clearInterval(id);
      }, [fetchStatus]);

      useEffect(() => {
        const observer = new MutationObserver(() => {
          setTheme(isDark() ? 'dark' : 'light');
        });
        observer.observe(document.body, { attributes: true });
        observer.observe(document.documentElement, { attributes: true });
        return () => observer.disconnect();
      }, []);

      const callAction = async (action) => {
        setLoading(true);
        try {
          await fetch(`${API_PREFIX}/${action}`, { method: 'POST' });
          await fetchStatus();
        } finally {
          setLoading(false);
        }
      };

      const copyUrl = () => {
        if (status?.url) {
          navigator.clipboard.writeText(status.url).catch(() => {});
        }
      };

      return h('div', { className: 'drwf-panel', 'data-drwf-theme': theme }, [
        h('div', { className: 'drwf-card', key: 'card' }, [
          h('h2', { className: 'drwf-title' }, '📱 远程访问（免费版）'),
          h('p', { className: 'drwf-sub' }, '通过 Tailscale 虚拟网络，在手机/平板上访问这台电脑的 DSH Web。'),

          status?.error && h('div', { className: 'drwf-row', key: 'err' }, [
            h('span', { className: 'drwf-label' }, '错误'),
            h('span', { className: 'drwf-value drwf-error' }, status.error),
          ]),

          h('div', { className: 'drwf-row', key: 'auth' }, [
            h('span', { className: 'drwf-label' }, 'DSH 会话代持'),
            h(StatusBadge, {
              ok: status?.authenticated,
              text: status?.authenticated ? '已就绪' : '未就绪',
            }),
          ]),

          h('div', { className: 'drwf-row', key: 'autostart' }, [
            h('span', { className: 'drwf-label' }, 'DSH 启动时自动开启'),
            h('button', {
              className: 'drwf-btn ' + (status?.autoStart ? 'drwf-btn-primary' : ''),
              onClick: async () => {
                setLoading(true);
                try {
                  const newValue = !status?.autoStart;
                  await fetch(`${API_PREFIX}/auto-start`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ autoStart: newValue }),
                  });
                  await fetchStatus();
                } finally {
                  setLoading(false);
                }
              },
              disabled: loading,
            }, status?.autoStart ? '已启用' : '未启用'),
          ]),

          h('div', { className: 'drwf-row', key: 'ts' }, [
            h('span', { className: 'drwf-label' }, 'Tailscale 状态'),
            h(StatusBadge, {
              ok: status?.tailscaleRunning,
              text: status?.tailscaleRunning ? '运行中' : '未运行 / 未安装',
            }),
          ]),

          h('div', { className: 'drwf-row', key: 'ip' }, [
            h('span', { className: 'drwf-label' }, '本机 Tailscale IP'),
            h('span', { className: 'drwf-value' }, status?.tailscaleIP || '—'),
          ]),

          h('div', { className: 'drwf-row', key: 'proxy' }, [
            h('span', { className: 'drwf-label' }, '本地代理'),
            h(StatusBadge, {
              ok: status?.running,
              text: status?.running ? '运行中' : '已停止',
            }),
          ]),

          status?.running && status?.url && h('div', { className: 'drwf-row', key: 'url' }, [
            h('span', { className: 'drwf-label' }, '手机访问地址'),
            h('div', { className: 'drwf-url' }, [
              h('input', { key: 'input', readOnly: true, value: status.url }),
              h('button', { key: 'copy', className: 'drwf-btn', onClick: copyUrl, disabled: loading }, '复制'),
            ]),
          ]),

          h('div', { className: 'drwf-actions', key: 'actions' }, [
            !status?.running
              ? h('button', {
                  key: 'start',
                  className: 'drwf-btn drwf-btn-primary',
                  onClick: () => callAction('start'),
                  disabled: loading || !status?.tailscaleIP,
                }, loading ? '启动中…' : '启动代理')
              : h('button', {
                  key: 'stop',
                  className: 'drwf-btn drwf-btn-danger',
                  onClick: () => callAction('stop'),
                  disabled: loading,
                }, loading ? '停止中…' : '停止代理'),
            h('button', { key: 'refresh', className: 'drwf-btn', onClick: fetchStatus, disabled: loading }, '刷新状态'),
          ]),

          h('div', { className: 'drwf-help', key: 'help' }, [
            h('strong', null, '使用步骤'),
            h('ol', null, [
              h('li', { key: 1 }, '在这台电脑和要远程访问的手机/平板上都安装 Tailscale，并登录同一个账号。'),
              h('li', { key: 2 }, '点击「启动代理」，插件会绑定到本机的 Tailscale IP。'),
              h('li', { key: 3 }, '在手机/平板的浏览器里打开上面的「手机访问地址」。'),
              h('li', { key: 4 }, '如果 Tailscale 走 P2P 直连，延迟会比较低；如果走官方中继，延迟可能较高。'),
            ]),
          ]),
        ]),
      ]);
    }

    function GlobeIcon() {
      return h('svg', {
        className: 'drwf-footer-icon',
        viewBox: '0 0 24 24',
        fill: 'currentColor',
        'aria-hidden': true,
      }, h('path', {
        d: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z',
      }));
    }

    function SidebarFooterAction({ wide }) {
      const [status, setStatus] = useState(null);
      const [loading, setLoading] = useState(false);

      const fetchStatus = useCallback(async () => {
        try {
          const res = await fetch(`${API_PREFIX}/status`);
          const data = await res.json();
          setStatus(data);
        } catch {
          setStatus(null);
        }
      }, []);

      useEffect(() => {
        fetchStatus();
        const id = setInterval(fetchStatus, 3000);
        return () => clearInterval(id);
      }, [fetchStatus]);

      const toggle = async () => {
        setLoading(true);
        try {
          await fetch(`${API_PREFIX}/toggle`, { method: 'POST' });
          await fetchStatus();
        } finally {
          setLoading(false);
        }
      };

      const running = status?.running;
      const statusClass = 'drwf-footer-status' + (running ? ' on' : '');
      const statusText = running ? '已开启' : '已关闭';
      const title = running ? '点击关闭远程访问代理' : '点击开启远程访问代理';

      return h('button', {
        className: 'drwf-footer-toggle',
        onClick: toggle,
        disabled: loading || !status,
        title,
      }, [
        h('div', { className: 'drwf-footer-toggle-left', key: 'left' }, [
          h(GlobeIcon, { key: 'icon' }),
          wide ? h('span', { className: 'drwf-footer-label', key: 'label' }, '远程访问') : null,
        ]),
        wide ? h('span', { className: statusClass, key: 'status' }, statusText) : null,
      ]);
    }

    // ── Entry ────────────────────────────────────────────────────────────────
    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'dsh-remote-web-free',
          order: 31,
          label: () => '📱 远程访问（免费版）',
        }, RemoteAccessPanel));

        try {
          ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
            name: 'sidebar.footer.action',
            id: 'dsh-remote-web-free-nav',
            order: 61,
            label: () => '远程访问',
          }, SidebarFooterAction));
        } catch (e) {
          // Old host without this slot: ignore, settings section still works.
        }
      },
    };
  },
});
