import { getMetadata } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';

const socialPlatforms = new Map([
  ['youtube.com', 'YouTube'],
  ['facebook.com', 'Facebook'],
  ['instagram.com', 'Instagram'],
  ['x.com', 'X'],
]);

function labelSocialLinks(footer) {
  footer.querySelectorAll('a[href]').forEach((link) => {
    if (link.textContent.trim() || link.getAttribute('aria-label')?.trim()
      || !link.querySelector('img')) return;

    const { hostname } = new URL(link.href);
    const platform = [...socialPlatforms].find(([domain]) => (
      hostname === domain || hostname.endsWith(`.${domain}`)
    ));
    if (platform) link.setAttribute('aria-label', `Follow us on ${platform[1]}`);
  });
}


export default async function decorate(block) {
  const footerMeta = getMetadata('footer');
  const footerPath = footerMeta ? new URL(footerMeta, window.location).pathname : '/footer';
  const fragment = await loadFragment(footerPath);


  block.textContent = '';
  const footer = document.createElement('div');
  while (fragment.firstElementChild) footer.append(fragment.firstElementChild);

  labelSocialLinks(footer);
  block.append(footer);
}
