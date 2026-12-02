import { getMetadata } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';
import { CART_STORAGE_KEY, CART_UPDATED_EVENT } from '../../scripts/constant.js';

const isDesktop = window.matchMedia('(min-width: 900px)');

function getCartItemCount() {
  const storedCart = window.localStorage.getItem(CART_STORAGE_KEY);
  if (!storedCart) return 0;

  const cart = JSON.parse(storedCart);
  if (!Array.isArray(cart)) {
    throw new Error('Saved cart data is invalid.');
  }

  return cart.reduce((count, item) => {
    const quantity = Number(item && item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new Error('Saved cart item has an invalid quantity.');
    }
    return count + quantity;
  }, 0);
}

function decorateCartCount(nav) {
  const cartIcon = nav.querySelector('.nav-tools .icon-cart');
  const cartLink = cartIcon?.closest('a');
  if (!cartLink) return;

  cartLink.href = '/cart-details';
  cartLink.classList.add('nav-cart-link');
  const badge = document.createElement('span');
  badge.className = 'nav-cart-count';
  badge.setAttribute('aria-hidden', 'true');
  cartLink.append(badge);

  function updateCartCount() {
    try {
      const count = getCartItemCount();
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count === 0;
      cartLink.setAttribute(
        'aria-label',
        `Shopping cart, ${count} ${count === 1 ? 'item' : 'items'}`,
      );
    } catch (error) {
      console.error('Unable to update cart count:', error);
      badge.textContent = '!';
      badge.hidden = false;
      cartLink.setAttribute('aria-label', 'Shopping cart count unavailable');
    }
  }

  updateCartCount();
  window.addEventListener(CART_UPDATED_EVENT, updateCartCount);
  window.addEventListener('storage', (event) => {
    if (event.key === CART_STORAGE_KEY || event.key === null) {
      updateCartCount();
    }
  });
}

function closeOnEscape(e) {
  if (e.code === 'Escape') {
    const nav = document.getElementById('nav');
    const navSections = nav.querySelector('.nav-sections');
    if (!navSections) return;
    const navSectionExpanded = navSections.querySelector('[aria-expanded="true"]');
    if (navSectionExpanded && isDesktop.matches) {
      toggleAllNavSections(navSections);
      navSectionExpanded.focus();
    } else if (!isDesktop.matches) {
      toggleMenu(nav, navSections);
      nav.querySelector('button').focus();
    }
  }
}

function closeOnFocusLost(e) {
  const nav = e.currentTarget;
  if (!nav.contains(e.relatedTarget)) {
    const navSections = nav.querySelector('.nav-sections');
    if (!navSections) return;
    const navSectionExpanded = navSections.querySelector('[aria-expanded="true"]');
    if (navSectionExpanded && isDesktop.matches) {
      toggleAllNavSections(navSections, false);
    } else if (!isDesktop.matches) {
      toggleMenu(nav, navSections, false);
    }
  }
}

function toggleAllNavSections(sections, expanded = false) {
  if (!sections) return;
  sections.querySelectorAll('.nav-drop > button').forEach((button) => {
    button.setAttribute('aria-expanded', expanded);
  });
}

function toggleMenu(nav, navSections, forceExpanded = null) {
  const expanded = forceExpanded !== null ? !forceExpanded : nav.getAttribute('aria-expanded') === 'true';
  const button = nav.querySelector('.nav-hamburger button');
  document.body.style.overflowY = (expanded || isDesktop.matches) ? '' : 'hidden';
  if (isDesktop.matches) {
    nav.removeAttribute('aria-expanded');
    button.removeAttribute('aria-expanded');
  } else {
    nav.setAttribute('aria-expanded', expanded ? 'false' : 'true');
    button.setAttribute('aria-expanded', String(!expanded));
  }
  toggleAllNavSections(navSections, expanded || isDesktop.matches ? 'false' : 'true');
  button.setAttribute('aria-label', expanded ? 'Open navigation' : 'Close navigation');

  if (!expanded || isDesktop.matches) {
    window.addEventListener('keydown', closeOnEscape);
    nav.addEventListener('focusout', closeOnFocusLost);
  } else {
    window.removeEventListener('keydown', closeOnEscape);
    nav.removeEventListener('focusout', closeOnFocusLost);
  }
}

export default async function decorate(block) {
  const navMeta = getMetadata('nav');
  const navPath = navMeta ? new URL(navMeta, window.location).pathname : '/nav';
  const fragment = await loadFragment(navPath);

  block.textContent = '';
  const nav = document.createElement('nav');
  nav.id = 'nav';
  while (fragment.firstElementChild) nav.append(fragment.firstElementChild);

  const classes = ['brand', 'sections', 'tools'];
  classes.forEach((c, i) => {
    const section = nav.children[i];
    if (section) section.classList.add(`nav-${c}`);
  });

  const navBrand = nav.querySelector('.nav-brand');
  const brandLink = navBrand?.querySelector('.button');
  if (brandLink) {
    brandLink.className = '';
    const buttonContainer = brandLink.closest('.button-container');
    if (buttonContainer) buttonContainer.className = '';
  }
  const brandAnchor = navBrand?.querySelector('a[href]');
  if (brandAnchor && !brandAnchor.getAttribute('aria-label')?.trim()) {
    brandAnchor.setAttribute('aria-label', 'ShoeHub home');
  }
  const brandImage = navBrand?.querySelector('img');
  if (brandImage) {
    brandImage.loading = 'eager';
    brandImage.fetchPriority = 'high';
  }

  const accountLink = nav.querySelector('.nav-tools .icon-account')?.closest('a');
  if (accountLink && !accountLink.getAttribute('aria-label')?.trim()) {
    accountLink.setAttribute('aria-label', 'Your account');
  }
  if (accountLink) accountLink.href = '/account/order';
  nav.querySelectorAll('.nav-tools img').forEach((image) => {
    image.loading = 'eager';
  });

  const navSections = nav.querySelector('.nav-sections');
  nav.setAttribute('aria-label', 'Main navigation');
  if (navSections) {
    const navLinks = navSections.querySelectorAll(':scope a');

    navLinks.forEach((link) => {
      link.querySelectorAll('u').forEach((underline) => {
        underline.replaceWith(...underline.childNodes);
      });
    });

    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    const currentLink = [...navLinks].find((link) => {
      const linkPath = new URL(link.href, window.location.href).pathname
        .replace(/\/+$/, '') || '/';
      return linkPath === currentPath;
    }) || [...navLinks].find((link) => (
      link.textContent.trim().toLowerCase() === 'collections'
      && ['/product-description', '/cart-details'].includes(currentPath)
    ));

    navLinks.forEach((link) => {
      link.addEventListener('click', () => {
        navLinks.forEach((navLink) => {
          navLink.classList.remove('active');
          navLink.removeAttribute('aria-current');
        });
        link.classList.add('active');
        link.setAttribute('aria-current', 'page');
      });
    });

    if (currentLink) {
      currentLink.classList.add('active');
      currentLink.setAttribute('aria-current', 'page');
    }

    navSections.querySelectorAll(':scope .default-content-wrapper > ul > li').forEach((navSection) => {
      const subList = navSection.querySelector(':scope > ul');
      if (!subList) return;
      navSection.classList.add('nav-drop');
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-expanded', false);
      [...navSection.childNodes].forEach((node) => {
        if (node !== subList) button.append(node);
      });
      navSection.prepend(button);
      button.addEventListener('click', () => {
        const expanded = button.getAttribute('aria-expanded') === 'true';
        if (isDesktop.matches) {
          button.focus();
          toggleAllNavSections(navSections);
        }
        button.setAttribute('aria-expanded', !expanded);
      });
    });
  }

  const hamburger = document.createElement('div');
  hamburger.classList.add('nav-hamburger');
  hamburger.innerHTML = `<button type="button" aria-controls="nav" aria-label="Open navigation">
      <span class="nav-hamburger-icon"></span>
    </button>`;
  hamburger.addEventListener('click', () => toggleMenu(nav, navSections));
  nav.prepend(hamburger);
  nav.setAttribute('aria-expanded', 'false');
  toggleMenu(nav, navSections, isDesktop.matches);
  isDesktop.addEventListener('change', () => toggleMenu(nav, navSections, isDesktop.matches));

  const navWrapper = document.createElement('div');
  navWrapper.className = 'nav-wrapper';
  navWrapper.append(nav);
  block.append(navWrapper);
  decorateCartCount(nav);
}
