// Theme aur zaban app khulne se pehle laga do (safed chamak na aaye). khata.theme = system | light | dark, khata.lang = ru | en | ur
(function () {
  try {
    var t = JSON.parse(localStorage.getItem('khata.theme') || '"system"');
    var d = t === 'dark' || (t === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = d ? 'dark' : 'light';
    var l = JSON.parse(localStorage.getItem('khata.lang') || '"ru"');
    document.documentElement.lang = l === 'en' ? 'en' : l === 'ur' ? 'ur' : 'ur-Latn';
    document.documentElement.dataset.lang = l;
  } catch (e) { /* */ }
})();
