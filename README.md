# Loon 淘宝去广告（个人镜像仓库）

两个插件，按需取用：

| 文件 | 来源 | 说明 |
| --- | --- | --- |
| `Taobao-AD.lpx` | 杏九（[xingjiu29/Taobao](https://github.com/xingjiu29/Taobao)） | 功能完整版：首页/我的/搜索/商详/购物车/闪购/菜鸟/订单全链路修剪，19 个开关 |
| `TB-AdClean.lpx` | 本仓库早期自制版 | 精简版：只做规则拦截 + 5 条 Rewrite，无脚本 |

两份都可以直接用 URL 导入：

```
https://raw.githubusercontent.com/littker/loon-tb-clean/main/Taobao-AD.lpx
https://raw.githubusercontent.com/littker/loon-tb-clean/main/TB-AdClean.lpx
```

## Taobao-AD.lpx

**署名归原作者 杏九**，本仓库只做了两处改动（其余逐字保留）：

1. 两条 `header-del` 追加删除 `sec-available-dictionary` / `Sec-Available-Dictionary`
   （原本只删 `available-dictionary` / `Available-Dictionary` / `x-zstd` / `X-Zstd`）。
2. `[Rule]` 最顶部新增 3 条：

   ```ini
   DOMAIN,amdc.m.taobao.com,REJECT
   DOMAIN,amdc.wapa.taobao.com,REJECT
   AND,((IP-ASN,37963),(PROTOCOL,UDP),(DEST-PORT,443)),REJECT
   ```

脚本本体不在本仓库，直接引用上游 `raw.githubusercontent.com/xingjiu29/Taobao/...`；
上游若改名或删库，Script 段会全部失效（规则与 Rewrite 不受影响）。

### 注意

- 插件用的是**旧版** Rewrite / Script 语法（`^url ... header-del`、`http-request ... script-path=`）。
  Loon 仍然兼容读取，但按文档口径新配置应写表达式语法；改这份文件时别混心态。
- `argument=[{...},{...}]` 这种方括号列表写法是上游在用的形式；当前文档里旧语法的示例是
  `argument={a,b}`。如果升级 Loon 后发现「首页精简」那几条不生效，先怀疑这里。
- `[Rule]` 顶部三条 `DOMAIN-SUFFIX,(alipay.com|alipayobjects.com|antgroup.com),DIRECT` 是给
  `IP-ASN,37963` 让路的白名单。两点要说清：文档口径下**域名规则的优先级本来就高于 IP 规则**
  （目标为域名时先匹配域名规则），所以这三条放哪里都不会被 IP-ASN 抢走，放最前面只是把意图写显式；
  而**裸 IP 连接**（无域名、无 SNI）三条都命中不了，IP-ASN 照杀——这种流量规则层救不了。
- 两条 `IP-ASN,37963` 规则都按 ASN 命中，**不区分 App**：
  37963 是阿里主 ASN，凡解析到阿里 IP 的都算，包括支付宝、钉钉、饿了么等共用阿里 CDN 的服务。

  `AND,((IP-ASN,37963),(PROTOCOL,UDP),(DEST-PORT,443)),REJECT`
  → 拒掉所有阿里 IP 的 UDP/443（QUIC 全灭）。

  `AND,((IP-ASN,37963),(DEST-PORT,443),(NOT,((PROTOCOL,HTTPS)))),REJECT`
  → 拒掉阿里 IP 上 `443` 且**未被识别为 HTTPS** 的连接。注意 `NOT,((PROTOCOL,HTTPS))`
  的判定依赖 Loon 能否认出这是 HTTP over TLS：TLS 1.3 无 SNI、或自定义私有 TLS 封装的长连接
  都可能落进「非 HTTPS」被误杀；反过来，如果某个私有协议恰好伪装成标准 HTTPS，这条就拦不到。
  它是**启发式**规则，不是精确匹配。

  只想管淘宝、不牵连其他阿里系 App 的话，把第一条换成
  `AND,((DOMAIN-SUFFIX,taobao.com),(PROTOCOL,UDP),(DEST-PORT,443)),REJECT`。
- `[Rule]` 里 `atoken.m.taobao.com`、`ossgw.alicdn.com`、`hudong.alicdn.com` 是 **DIRECT**，
  不是拦截——保留原样，别当成广告域删了。

## TB-AdClean.lpx（自制精简版）

只做规则拦截 + 5 条 Rewrite，不挂脚本，不拦 QUIC：

- `[Rule]` 32 条：阿里妈妈 `tanx.com`、弹窗与小组件、直播流（含 `AND,((PROTOCOL,UDP),(DEST-PORT,1106))`）、埋点上报
- `[Rewrite]` 5 条：直播榜单页、直播会场、大促横通（`hengtong|dacuka`）、支付宝 `logConfig.do`、`d.alicdn.com/alilog`
- `[MitM]` 4 个域名；`tb_home_clean.js` 保留但当前未引用

**已知取舍**：没有 QUIC 拦截，QUIC 连接不进 TLS，MitM 解不出明文，那 5 条 Rewrite 在 QUIC 上不生效。
要稳就在 `[Rule]` 最前面加回：

```ini
AND,((DOMAIN-SUFFIX,taobao.com),(PROTOCOL,UDP),(DEST-PORT,443)),REJECT
AND,((DOMAIN-SUFFIX,alicdn.com),(PROTOCOL,UDP),(DEST-PORT,443)),REJECT
```

想恢复首页 JSON 净化（摘营销卡而不是挡请求），把 `[Script]` 段加回去：

```ini
[Script]
response if ${url} ~= /^https:\/\/(guide-acs|acs)\.m\.taobao\.com\/gw\/mtop\.taobao\.wireless\.home\.newface\.awesome\.get\// then script("https://raw.githubusercontent.com/littker/loon-tb-clean/main/tb_home_clean.js", {}) with timeout=20, requires_body=true, tag="淘宝首页红框净化"
```

## 通用

- MitM 必需：证书已安装并在「设置 → 证书信任设置」里信任；`[Mitm] hostname` 会与主配置合并。
- 域名 REJECT 在默认 `dns-reject-mode = NoAnswer` 下会让 App 反复重试；
  想更干净可在主配置设 `dns-reject-mode = NXDomain`，或换成 `REJECT-DROP`。
- 分发靠 URL 安装时若要用 `#!source` 校验，写 URL 的 SHA-256：
  `printf '%s' '<url>' | shasum -a 256`。它不是签名，只能提示「下载地址是否作者指定」。
