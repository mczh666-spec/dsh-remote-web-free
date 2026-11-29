# 远程访问（免费版）

通过 **Tailscale** 免费远程访问你这台电脑上的 DeepSeek Harness Web。

## 功能

- 检测 Tailscale 运行状态和本机 Tailscale IP。
- 一键启动/停止本地 HTTP/WebSocket 代理。
- 在手机/平板浏览器里打开生成的地址即可使用 DSH Web。

## 使用前提

1. 在这台电脑和要远程访问的设备上都安装 Tailscale。
2. 两边登录**同一个 Tailscale 账号**（同一个 tailnet）。
3. 保持这台电脑上的 Tailscale 处于连接状态。

## 使用步骤

1. 打开 DSH 设置页里的「📱 远程访问（免费版）」栏目。
2. 确认「Tailscale 状态」为运行中，且已显示本机 Tailscale IP。
3. 点击「启动代理」。
4. 复制「手机访问地址」，在手机/平板浏览器中打开。

## 注意事项

- 代理默认绑定到本机 Tailscale IP 的 `35166` 端口；如果绑定失败会回退到 `0.0.0.0` 并限制只允许 Tailscale IP 段访问。
- 远程访问的延迟取决于 Tailscale 是否走 P2P 直连。如果走官方中继，延迟可能较高。
- 此插件不会加密或替代 Tailscale 的加密隧道，所有流量仍走 Tailscale。

## 与官方插件的区别

官方 `dsh-remote-web` 使用云端中继服务器，所以不需要自己安装 Tailscale，但需要付费。
本插件完全本地运行，不依赖任何第三方中继，数据只走你自己的 Tailscale 网络。
