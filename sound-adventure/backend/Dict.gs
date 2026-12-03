// 伺服器用注音字典：從老師雲端硬碟的「生字冒險谷_注音字典.json」讀取（教育部常用字主要讀音，依讀音分組），並快取 6 小時。
// 目標字的讀音以老師確認的任務資料為準，這裡只用來推辨識文字的讀音。
var DICT_FILE_ID = '1AbugP8YkrW1n0DapzWVXd469Xv2VvQbg';
var ZHUYIN_DICT = (function () {
  var cache = CacheService.getScriptCache(), s = cache.get('zhuyinGroups');
  if (!s) {
    try {
      s = DriveApp.getFileById(PropertiesService.getScriptProperties().getProperty('DICT_FILE_ID') || DICT_FILE_ID).getBlob().getDataAsString('UTF-8');
      cache.put('zhuyinGroups', s, 21600);
    } catch (e) { s = '{}'; }
  }
  var g = JSON.parse(s), o = {};
  for (var k in g) { var t = g[k]; for (var i = 0; i < t.length; i++) o[t.charAt(i)] = [k]; }
  return o;
})();
