// NaučMa web: Google sign-in (Google Identity Services token flow) and Google Picker, called from Dart.
(function () {
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[data-src="' + src + '"]');
      if (existing && existing.dataset.loaded) return resolve();
      var s = existing || document.createElement('script');
      s.dataset.src = src;
      s.src = src; s.async = true;
      s.onload = function () { s.dataset.loaded = '1'; resolve(); };
      s.onerror = function () { reject(new Error('load')); };
      if (!existing) document.head.appendChild(s);
    });
  }
  var gisReady = loadScript('https://accounts.google.com/gsi/client');
  var gapiReady = null;
  var clients = {};

  // Must be called synchronously inside the tap, otherwise iOS Safari blocks the Google popup.
  // Resolves to a JSON string: {"access_token","expires_in","scope"} or {"error","message"}.
  function connect(clientId, scopes, prompt, hint) {
    return new Promise(function (resolve) {
      var done = false;
      function finish(v) { if (!done) { done = true; resolve(JSON.stringify(v)); } }
      function start() {
        try {
          var key = clientId + ' ' + scopes;
          var c = clients[key];
          if (!c) {
            c = google.accounts.oauth2.initTokenClient({
              client_id: clientId,
              scope: scopes,
              callback: function () {},
              error_callback: function () {},
            });
            clients[key] = c;
          }
          c.callback = function (r) {
            if (r && r.access_token) finish({ access_token: r.access_token, expires_in: Number(r.expires_in || 3600), scope: r.scope || '' });
            else finish({ error: (r && r.error) || 'unknown', message: (r && r.error_description) || '' });
          };
          c.error_callback = function (e) { finish({ error: (e && e.type) || 'unknown', message: (e && e.message) || '' }); };
          var cfg = { prompt: prompt == null ? '' : prompt };
          if (hint) cfg.hint = hint;
          c.requestAccessToken(cfg);
        } catch (e) {
          finish({ error: 'exception', message: String(e) });
        }
      }
      if (window.google && google.accounts && google.accounts.oauth2) start();
      else gisReady.then(start, function () { finish({ error: 'gis_load_failed' }); });
    });
  }

  function revoke(token) {
    try { google.accounts.oauth2.revoke(token, function () {}); } catch (e) {}
  }

  var READABLE = [
    'application/vnd.google-apps.document',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/pdf', 'text/plain', 'text/markdown',
    'image/png', 'image/jpeg', 'image/webp',
    'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav',
    'audio/ogg', 'audio/aac', 'audio/opus', 'audio/webm'
  ].join(',');

  // Resolves to a JSON string: [{id,name,mimeType,sizeBytes}], "cancel" or {"error"}.
  function pick(token, apiKey, appId, mode) {
    return new Promise(function (resolve) {
      gapiReady = gapiReady || loadScript('https://apis.google.com/js/api.js').then(function () {
        return new Promise(function (ok, bad) { gapi.load('picker', { callback: ok, onerror: bad }); });
      });
      gapiReady.then(function () {
        try {
          var view = new google.picker.DocsView(google.picker.ViewId.DOCS)
            .setIncludeFolders(true)
            .setSelectFolderEnabled(false)
            .setMimeTypes(mode === 'files' ? READABLE :
              'application/vnd.google-apps.document,application/vnd.openxmlformats-officedocument.wordprocessingml.document');
          new google.picker.PickerBuilder()
            .enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
            .setOAuthToken(token)
            .setDeveloperKey(apiKey)
            .setAppId(appId)
            .setOrigin(window.location.protocol + '//' + window.location.host)
            .addView(view)
            .setCallback(function (data) {
              if (data.action === google.picker.Action.PICKED) {
                resolve(JSON.stringify((data.docs || []).map(function (d) {
                  return { id: d.id, name: d.name, mimeType: d.mimeType, sizeBytes: d.sizeBytes };
                })));
              } else if (data.action === google.picker.Action.CANCEL) {
                resolve('cancel');
              }
            })
            .build()
            .setVisible(true);
        } catch (e) {
          resolve(JSON.stringify({ error: 'picker', message: String(e) }));
        }
      }, function () { gapiReady = null; resolve(JSON.stringify({ error: 'picker_load_failed' })); });
    });
  }

  window.naucmaDrive = { connect: connect, pick: pick, revoke: revoke };
})();
