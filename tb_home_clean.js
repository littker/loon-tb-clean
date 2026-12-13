// tb_home_clean.js — 淘宝首页 newface 响应净化
// 由「淘宝自制净化插件」调用：response if ... mtop.taobao.wireless.home.newface.awesome.get
// 依赖：Loon 新版 Script 语法（3.5.1 build 983+），requires_body=true
// 设计原则：宁可少删，不可误删。只删「明确是营销/广告/直播」的节点，其余原样保留。

// ====== 可调参数 ======
// 1) 键名命中即整块删除（大小写不敏感，精确匹配，避免误伤 abc.ad 之类）
var DROP_KEYS = [
  'banner', 'bannerList', 'banners', 'topBanner', 'syncBanner',
  'marketing', 'marketingInfo', 'promotion', 'promotionInfo', 'promotions',
  'ad', 'ads', 'adInfo', 'adList', 'adData', 'adItem',
  'redPacket', 'redpacket', 'coupon', 'coupons',
  'popup', 'popups', 'splash', 'guidePopup', 'popWindow',
  'campaign', 'bigPromotion', 'activityBanner', 'floatLayer'
];

// 2) 节点文案命中即删除（针对「双12」「大促」这类横幅，标题里一定带字）
var DROP_TEXT = /双\s*1[12]|双十一|双十二|大促|狂促|预售|跨店满减|限时抢|百亿补贴|红包雨|直播间/;

// 3) 节点自报身份是广告/营销/直播时删除
var DROP_TYPE = /^(ad|ads|advert\w*|marketing\w*|promotion\w*|live|liveCard|liveHome\w*|popup\w*|banner\w*)$/i;

// ====== 工具 ======
function log(msg) {
  try { console.log('[tb_home_clean] ' + msg); } catch (e) {}
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

// 判断一个对象是否是「营销节点」：自报类型 / 带广告位 id / 文案命中
function looksPromo(node) {
  if (!isPlainObject(node)) return false;

  var typeKeys = ['type', 'cardType', 'templateType', 'templateName', 'trackName', 'utLogType'];
  for (var i = 0; i < typeKeys.length; i++) {
    var v = node[typeKeys[i]];
    if (typeof v === 'string' && DROP_TYPE.test(v)) return true;
  }

  if (node.isAd === true || node.adId || node.ad_id || node.marketingId || node.marketing_id) return true;

  var textKeys = ['title', 'subtitle', 'text', 'name', 'content', 'desc'];
  for (var j = 0; j < textKeys.length; j++) {
    var t = node[textKeys[j]];
    if (typeof t === 'string' && DROP_TEXT.test(t)) return true;
  }
  return false;
}

var removed = 0;

// 递归净化：返回 true 表示当前节点应被丢弃
function prune(node, depth, path, debug) {
  if (depth > 40) return false;

  if (Array.isArray(node)) {
    for (var i = node.length - 1; i >= 0; i--) {
      var item = node[i];
      if (looksPromo(item) || prune(item, depth + 1, path + '[' + i + ']', debug)) {
        node.splice(i, 1);
        removed++;
        if (debug) log('drop array item ' + path + '[' + i + ']');
      }
    }
    return false;
  }

  if (!isPlainObject(node)) return false;

  var keys = Object.keys(node);
  for (var k = 0; k < keys.length; k++) {
    var key = keys[k];
    var val = node[key];

    if (DROP_KEYS.indexOf(key) >= 0) {
      delete node[key];
      removed++;
      if (debug) log('drop key ' + path + '.' + key);
      continue;
    }

    if (Array.isArray(val)) {
      prune(val, depth + 1, path + '.' + key, debug);
    } else if (isPlainObject(val)) {
      if (looksPromo(val)) {
        delete node[key];
        removed++;
        if (debug) log('drop object ' + path + '.' + key);
      } else {
        prune(val, depth + 1, path + '.' + key, debug);
      }
    }
  }
  return false;
}

// ====== 主流程 ======
(function main() {
  var debug = false;
  try { debug = !!($argument && $argument.debug); } catch (e) {}

  var body = $response && $response.body;
  if (!body) { log('no body, pass through'); $done({}); return; }
  if (typeof body !== 'string') {
    log('binary body, pass through');
    $done({});
    return;
  }
  if (body.length > 2 * 1024 * 1024) {
    log('body too large (' + body.length + '), pass through');
    $done({});
    return;
  }
  if (body.charAt(0) !== '{') {
    log('not json, pass through');
    $done({});
    return;
  }

  var outer;
  try {
    outer = JSON.parse(body);
  } catch (e) {
    log('outer json parse failed: ' + e);
    $done({});
    return;
  }

  // mtop 的 result 有两种形态：对象，或被再编码一次的 JSON 字符串
  var innerIsString = false;
  var target = null;
  var inner = null;

  if (outer && outer.data && typeof outer.data.result === 'string') {
    try {
      inner = JSON.parse(outer.data.result);
      innerIsString = true;
    } catch (e) {
      log('inner json parse failed: ' + e);
      $done({});
      return;
    }
    target = inner && inner.data ? inner.data : inner;
  } else if (outer && outer.data && isPlainObject(outer.data.result)) {
    inner = outer.data.result;
    target = inner.data ? inner.data : inner;
  } else if (outer && outer.data) {
    target = outer.data;
  } else {
    target = outer;
  }

  if (!target || typeof target !== 'object') {
    log('no target node, pass through');
    $done({});
    return;
  }

  prune(target, 0, 'root', debug);

  var out;
  try {
    out = innerIsString ? JSON.stringify(inner) : null;
  } catch (e) {
    log('stringify inner failed: ' + e);
    $done({});
    return;
  }

  var payload;
  try {
    if (innerIsString) {
      outer.data.result = out;
      payload = JSON.stringify(outer);
    } else {
      payload = JSON.stringify(outer);
    }
  } catch (e) {
    log('stringify outer failed: ' + e);
    $done({});
    return;
  }

  log('done, removed ' + removed + ' node(s), ' + body.length + ' -> ' + payload.length + ' bytes');
  $done({ body: payload });
})();
