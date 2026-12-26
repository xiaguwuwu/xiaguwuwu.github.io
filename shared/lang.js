// 作品集的中英文 URL 固定对应各自语言；点击切换链接才会切换页面。
// 个人主页没有独立语言 URL，仍根据保存的偏好和浏览器语言选择文案。
(function(){
  var d = document.documentElement, page = d.getAttribute('data-lang-page'), saved = null;
  try { saved = localStorage.getItem('site-lang'); } catch(e){}
  var sys = (navigator.languages && navigator.languages[0]) || navigator.language || '';
  var want = saved === 'zh' || saved === 'en' ? saved : (/^zh\b/i.test(sys) ? 'zh' : 'en');
  window.SITE_LANG = page || want;
  window.setSiteLang = function(l){ try { localStorage.setItem('site-lang', l); } catch(e){} };
  if(!page) d.lang = want === 'en' ? 'en' : 'zh-CN';
})();
