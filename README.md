# 淘宝自制净化插件（Loon）

两个文件：

- `TB-AdClean.lpx` —— 插件本体（新版 Rewrite / Script 表达式语法，需 Loon ≥ 3.5.1 build 983）
- `tb_home_clean.js` —— 首页 newface 响应净化脚本，插件通过 raw URL 引用并按需传入 `{debug}`

## 安装

1. Loon → 配置 → 插件 → 右上角 + → 从 URL 导入，粘贴：

   ```
   https://raw.githubusercontent.com/littker/loon-tb-clean/main/TB-AdClean.lpx
   ```

2. 插件里的 Script 已指向本仓库的 raw 地址，不需要再手动放脚本文件。
   换成自己的 fork 或改成本地文件时，改这一行即可：
   `script("https://raw.githubusercontent.com/littker/loon-tb-clean/main/tb_home_clean.js", {${debug}})`
3. 确认 MitM 已生效：证书已安装并在「设置 → 证书信任设置」里信任；
   `[MitM] hostname` 会与主配置合并，无需在主配置里再抄一遍。
4. 插件详情页打开「调试日志」，刷一次淘宝首页，在 Loon 日志里搜 `[tb_home_clean]`。

## 为什么最前面有 QUIC 规则

淘宝走 QUIC（UDP/443）时根本不发 TLS ClientHello，MitM 拿不到明文，首页脚本也就无从改写。
所以两条 `AND` 规则把 taobao.com / alicdn.com 的 UDP/443 直接 REJECT，逼客户端回落 TCP + TLS：

```
AND,((DOMAIN-SUFFIX,taobao.com),(PROTOCOL,UDP),(DEST-PORT,443)),REJECT
AND,((DOMAIN-SUFFIX,alicdn.com),(PROTOCOL,UDP),(DEST-PORT,443)),REJECT
```

这两条必须排在 `[Rule]` 最前——否则后面的 `DOMAIN-SUFFIX` 先命中、流量已经按 QUIC 转发走了。
等价的简化写法是 `PROTOCOL,QUIC,REJECT`（官方示例就是这么写的），区别是前者连非 QUIC 的 UDP/443
一起拦，后者只拦识别得出的 QUIC。

AMDC 调度靠域名规则封住即可；早先写死的两条 `IP-CIDR`（59.82.34.255 / 59.82.9.145）已移除——
阿里调度 IP 会漂移，写死既拦不全，又得额外加 `no-resolve` 才不会给每个请求做 DNS。
真正直连 IP 的 HTTP 调度请求，由 `[Rewrite]` 里那条 IP 正则兜底。

## 相对原始草稿改了什么

| 问题 | 处理 |
| --- | --- |
| 旧 Rewrite 语法（`^url ... reject-200`） | 改成 `request if ${url} ~= /.../ then reject(200)` |
| 旧 `reject`（直接断开）新语法里没有对应 Action | AMDC 那条改成 `reject(404)`；要静默丢包就给规则换 `REJECT-DROP` |
| `logConfig.do` 用 reject-200 返回空 Body，客户端可能 JSON 解析失败后重试 | 改用 `reject_dict(200)`，返回 `{}` |
| 旧 Script 语法 + `requires-body` | 改成 `response if ... then script(...) with requires_body=true`（下划线） |
| 草稿里只有脚本路径，没有脚本本体 | 补 `tb_home_clean.js` |
| `DOMAIN,adashx.m.taobao.com` 写了两遍 | 去重 |
| 缺元数据 | 补 `#!date` `#!system` `#!loon_version = 3.5.1(983)`（拦住不支持新语法的旧版本） |
| 段名大小写不统一 | 统一为文档口径 `[MitM]` |
| 无法调试 | 加 `[Argument] debug` 开关，脚本可打印每次删掉的节点路径 |

## 脚本能删什么

`DROP_KEYS`（整块删除的键名）、`DROP_TEXT`（文案命中：双11/双12/大促/直播间…）、
`DROP_TYPE`（节点自报 type 是 ad/marketing/promotion/live 等）三组规则，
在文件顶部按需增删。默认策略是「宁可少删」：只删明确带营销身份的节点，其余原样透传。

已用假 payload 验证：`banner`（双12）、`liveCard`、`marketing` 键、标题含「双12」的商品被删，
正常卡片与 toolbar 保留；解析失败 / 非 JSON / 体积 > 2MB 时原样放行。

## 已知风险

- `evo.m.taobao.com`（端智能）、`ugcdn.taobao.com`（图片 CDN）、`sjarvis.taobao.com`（端上算法包）
  被整域拦截后，可能出现推荐不准、图片加载失败。建议先单独关掉这几条观察。
- 域名 REJECT 在默认 `dns-reject-mode = NoAnswer` 下会让 App 反复重试；想更干净可在主配置设
  `dns-reject-mode = NXDomain`，或把这批规则换成 `REJECT-DROP`。
- 首页接口结构随时会变；`tb_home_clean.js` 失效时先看调试日志里 `removed 0 node(s)`。
- QUIC 全量 REJECT 后，首个请求会多一次 TCP 重连（约几十到几百毫秒），视频类可能要等回落；
  如果某个业务因此变慢，把 alicdn 那条去掉、只保留 taobao.com 试试。

## 分发

只有通过 URL 安装才需要 `#!source`：把用户实际填写的完整 URL 做 SHA-256 写进插件头即可
（`printf '%s' '<url>' | shasum -a 256`），用于提示「当前下载地址是否作者指定地址」，不是签名。
