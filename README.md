# dsh-remote-web-free

通过 [Tailscale](https://tailscale.com/) 免费远程访问你这台电脑上的 **DeepSeek Harness (DSH) Web**。

无需公网 IP、无需端口映射、无需付费中继。手机、平板、另一台电脑只要和这台机器在同一个 Tailscale 网络里，就能用浏览器直接操作 DSH。

## 功能

- 自动检测 Tailscale 运行状态和本机 Tailscale IP。
- 一键启动/停止本地 HTTP + WebSocket 代理（默认端口 `35166`）。
- 自动代持 DSH 浏览器会话 Cookie，手机打开即可用，无需额外登录。
- 注入 `streamBaseUrl`，让手机页面的 WebSocket 正确连到代理。
- 设置页面板 + 左下角侧边栏开关。
- 可选「DSH 启动时自动开启」。

## 安装前提

1. 这台电脑和要远程访问的设备都安装 [Tailscale](https://tailscale.com/download)。
2. 两边登录**同一个 Tailscale 账号**（同一个 tailnet）。
3. DSH 版本支持插件 bundle（`dsh.bundle.patch`）。

## 安装

在 DSH 的 **插件 → 添加插件** 里，粘贴下面任意一个地址：

**Git 仓库：**

```
https://github.com/mczh666-spec/dsh-remote-web-free
```

**Release 压缩包（国内推荐，不走 git clone）：**

```
https://github.com/mczh666-spec/dsh-remote-web-free/releases/download/v1.0.0/dsh-remote-web-free-1.0.0.tgz
```

也可以下载 `.tgz` 后把**本地绝对路径**填进去，或者把 `.tgz` 传到自己的对象存储/CDN 后填那个公网 URL（必须以 `.tgz` 结尾）。

安装后启用 `dsh-remote-web-free` bundle，并重启 DSH。

## 使用

1. 打开 DSH 设置 → **📱 远程访问（免费版）**。
2. 确认 Tailscale 状态为运行中，并显示本机 Tailscale IP。
3. 点「启动代理」，或点左下角「远程访问」开关。
4. 用手机浏览器打开面板里显示的地址，例如 `http://100.x.x.x:35166`。

想让 DSH 每次启动都自动开启，在面板里打开「DSH 启动时自动开启」。

## 安全说明

- 代理只监听本机 Tailscale IP；回退到 `0.0.0.0` 时只允许 Tailscale 网段（`100.64.0.0/10`）访问。
- 流量始终走 Tailscale 的加密隧道，本插件不额外加密，也不经过任何第三方中继。
- 远程设备能操作你的 DSH，请只把 Tailscale 账号共享给可信设备。

## 与官方 `dsh-remote-web` 的区别

| | 官方插件 | 本插件 |
|---|---|---|
| 中继 | 云端中继，需付费 | 无中继，纯 Tailscale |
| 安装前提 | 无需 Tailscale | 需要 Tailscale |
| 数据路径 | 经过官方服务器 | 只走你自己的 tailnet |

## License

MIT
