# 淘宝自制净化插件（Loon）

当前版本：**精简高效版**——只做规则拦截 + 5 条 Rewrite，不再挂首页脚本，也不再拦 QUIC。

- `TB-AdClean.lpx` —— 插件本体（新版 Rewrite 表达式语法，需 Loon ≥ 3.5.1 build 983）
- `tb_home_clean.js` —— 首页 newface 净化脚本，**当前插件未引用**，保留给需要时回挂

## 安装

Loon → 配置 → 插件 → 右上角 + → 从 URL 导入：

```
https://raw.githubusercontent.com/littker/loon-tb-clean/main/TB-AdClean.lpx
```

要求 MitM 已生效：证书安装并在「设置 → 证书信任设置」里信任。
`[MitM] hostname` 会与主配置合并，无需在主配置里再抄一遍。

## 这一版拦什么

| 分组 | 内容 |
| --- | --- |
| 1. 阿里妈妈 | `tanx.com` 整域、两条 `cloudvideocdn` 广告视频流 |
| 2. 弹窗与小组件 | `poplayer.template.alibaba.com`、`ugcdn.taobao.com`、`evo.m.taobao.com`、`yixiu-abtest.alicdn.com` |
| 3. 直播 | 15 条直播/RTC/算法包域名 + `AND,((PROTOCOL,UDP),(DEST-PORT,1106))` 备用 UDP 线路 |
| 4. 埋点 | `mmstat.com`、`adashx`、`h-adashx`、`alimelog`、`mtl`、`acjs`、`ark-cls` 等 |

Rewrite 5 条：直播榜单页、直播会场预加载、大促横通页（`hengtong|dacuka`）、支付宝 `logConfig.do`（回 `{}`）、
阿里前端埋点脚本 `d.alicdn.com/alilog/`（回 200 空 Body）。

## 与上一版相比，删掉了什么（会影响效果，请知悉）

| 删除项 | 后果 |
| --- | --- |
| `AND,((DOMAIN-SUFFIX,taobao.com),(PROTOCOL,UDP),(DEST-PORT,443))` 及 alicdn 同款 | 淘宝可以继续走 QUIC，**QUIC 流量不进 TLS，MitM 解不出明文**，本插件 5 条 Rewrite 在 QUIC 连接上不生效 |
| `DOMAIN,amdc.m.taobao.com,REJECT` 与 AMDC 的 IP 正则 Rewrite | HTTPDNS 调度不再被封，客户端可能绕过标准 HTTPS，同样是「Rewrite 可能不生效」 |
| `[Script]` 整段 | 首页红框营销卡、双12 横幅不再从 JSON 里摘除，只能靠上面的 Rule/Rewrite 挡请求 |
| `[MitM] hostname` 里的 `acs.m.taobao.com` / `guide-acs.m.taobao.com` | 仅影响脚本，没有脚本时无影响 |

想恢复首页净化，把这两行加回去即可（脚本已在仓库里）：

```ini
[Script]
response if ${url} ~= /^https:\/\/(guide-acs|acs)\.m\.taobao\.com\/gw\/mtop\.taobao\.wireless\.home\.newface\.awesome\.get\// then script("https://raw.githubusercontent.com/littker/loon-tb-clean/main/tb_home_clean.js", {}) with timeout=20, requires_body=true, tag="淘宝首页红框净化"

[MitM]
hostname = web.m.taobao.com, pages-fast.m.taobao.com, gw.alipayobjects.com, d.alicdn.com, guide-acs.m.taobao.com, acs.m.taobao.com
```

想恢复 QUIC 强制降级，在 `[Rule]` 最前面加回：

```ini
AND,((DOMAIN-SUFFIX,taobao.com),(PROTOCOL,UDP),(DEST-PORT,443)),REJECT
AND,((DOMAIN-SUFFIX,alicdn.com),(PROTOCOL,UDP),(DEST-PORT,443)),REJECT
```

## 已知风险

- `AND,((PROTOCOL,UDP),(DEST-PORT,1106)),REJECT` 不限域名，任何走 UDP/1106 的业务都会被拦；
  如果有别的 App 用这个端口，行为会受影响。
- `evo.m.taobao.com`（端智能）、`ugcdn.taobao.com`（图片 CDN）、`sjarvis.taobao.com`（端上算法包）
  整域拦截后可能出现推荐不准、图片加载失败，建议先单独关掉这几条观察。
- `d.alicdn.com/alilog/` 返回 200 空 Body：页面脚本标签会加载到空文件，一般不报错；
  如果某页面白屏，先把这条注释掉再看。
- 域名 REJECT 在默认 `dns-reject-mode = NoAnswer` 下会让 App 反复重试；想更干净可在主配置设
  `dns-reject-mode = NXDomain`，或把这批规则换成 `REJECT-DROP`。

## 分发

只有通过 URL 安装才需要 `#!source`：把用户实际填写的完整 URL 做 SHA-256 写进插件头即可
（`printf '%s' '<url>' | shasum -a 256`），用于提示「当前下载地址是否作者指定地址」，不是签名。
