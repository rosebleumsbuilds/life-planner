if (location.protocol === 'https:') {
  const show = (id, text) => { document.getElementById(id).textContent = text; };
  show('origin', location.origin);
  show('home', new URL('./', location.href).href);
  show('privacy', new URL('privacy.html', location.href).href);
  show('terms', new URL('terms.html', location.href).href);
  show('domain', location.hostname);
}
