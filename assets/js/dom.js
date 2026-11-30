/**
 * Tiny DOM builder. Strings become text nodes (never HTML), so content from
 * content.json cannot inject markup. Attributes are set one by one; "href"
 * values must already be validated by content.js.
 */

export function h(tag, attrs = {}, ...children) {

  const el = document.createElement(tag);

  for (const [name, value] of Object.entries(attrs)) {

    if (value === null || value === undefined || value === false) {
      continue;
    }

    if (name === 'class') {
      el.className = value;
    }
    else if (name === 'dataset') {
      Object.assign(el.dataset, value);
    }
    else if (name.startsWith('on') && typeof value === 'function') {
      el.addEventListener(name.slice(2), value);
    }
    else {
      el.setAttribute(name, value === true ? '' : String(value));
    }

  }

  append(el, children);

  return el;

}


function append(el, children) {

  for (const child of children) {

    if (child === null || child === undefined || child === false) {
      continue;
    }

    if (Array.isArray(child)) {
      append(el, child);
    }
    else if (child instanceof Node) {
      el.appendChild(child);
    }
    else {
      el.appendChild(document.createTextNode(String(child)));
    }

  }

}


/*
 * The site's own hosts (both addresses: the custom domain and GitHub Pages,
 * which 301s to it). A link from content.json to one of them is ours, not
 * external: it becomes a same-site path, so it never points search engines at
 * the old address and keeps working whichever host is live (tools/site-domain.mjs).
 */
const OWN_HOSTS = new Set(['stathanasiosyouthsafaga.social', 'www.stathanasiosyouthsafaga.social', 'stathanasiosyouth.github.io']);


/* A same-site path for an absolute link to our own site, else null. */
export function ownPath(href) {

  const match = /^https?:\/\/([^/?#:]+)(?::\d+)?([/?#].*)?$/i.exec(String(href || ''));
  if (!match) return null;

  const host = match[1].toLowerCase();
  const here = typeof location === 'undefined' ? '' : location.hostname.toLowerCase();
  if (!OWN_HOSTS.has(host) && host !== here) return null;

  const rest = match[2] || '/';
  return rest.startsWith('/') ? rest : `/${rest}`;

}


/* Attributes for links that leave the site (links to our own site stay in the tab). */
export function external(href) {

  const own = ownPath(href);
  if (own) return { href: own };

  return { href, target: '_blank', rel: 'noopener' };

}
