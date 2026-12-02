import {
  CART_STORAGE_KEY,
  CART_UPDATED_EVENT,
  PRODUCT_LIST_PAGE,
} from '../../scripts/constant.js';

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = text;
  return element;
}

function formatPrice(price, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(price);
}

function readCart() {
  const storedCart = window.localStorage.getItem(CART_STORAGE_KEY);
  if (!storedCart) return [];

  const cart = JSON.parse(storedCart);
  if (!Array.isArray(cart)) {
    throw new Error('Saved cart data is invalid.');
  }

  return cart.map((item) => {
    const price = Number(item && item.price);
    const quantity = Number(item && item.quantity);

    if (!item || !item.name || !Number.isFinite(price) || price < 0
      || !Number.isInteger(quantity) || quantity < 1) {
      throw new Error('A saved cart item has invalid product details.');
    }

    return {
      id: String(item.id ?? item.sku ?? ''),
      name: item.name,
      image: item.image || '',
      price,
      currency: item.currency || 'INR',
      quantity,
    };
  });
}

function renderError(block, error) {
  console.error('Unable to load cart:', error);
  const message = createElement(
    'p',
    'cart-details__message cart-details__message--error',
    'Unable to read your cart. Please return to the product list and try again.',
  );
  message.setAttribute('role', 'alert');
  block.replaceChildren(
    message,
  );
}

export default function decorate(block) {
  let cart;
  try {
    cart = readCart();
  } catch (error) {
    renderError(block, error);
    return;
  }

  block.replaceChildren();

  const heading = createElement('h1', 'cart-details__title', 'Your Cart');
  block.append(heading);

  if (cart.length === 0) {
    const emptyMessage = createElement(
      'p',
      'cart-details__empty',
      'Your cart is empty.',
    );
    const productsLink = createElement(
      'a',
      'cart-details__button cart-details__button--secondary',
      'Continue Shopping',
    );
    productsLink.href = PRODUCT_LIST_PAGE;
    block.append(emptyMessage, productsLink);
    return;
  }

  const itemCount = cart.reduce((total, item) => total + item.quantity, 0);
  const orderTotal = cart.reduce(
    (total, item) => total + (item.price * item.quantity),
    0,
  );
  const list = createElement('ul', 'cart-details__items');

  cart.forEach((item, index) => {
    const row = createElement('li', 'cart-details__item');
    if (item.image) {
      const image = createElement('img', 'cart-details__image');
      image.src = new URL(item.image, window.location.origin).href;
      image.alt = item.name;
      image.loading = index === 0 ? 'eager' : 'lazy';
      if (index === 0) image.fetchPriority = 'high';
      row.append(image);
    }

    const details = createElement('div', 'cart-details__item-info');
    const name = createElement('h2', 'cart-details__item-name', item.name);
    const price = createElement(
      'p',
      'cart-details__item-price',
      `Unit price: ${formatPrice(item.price, item.currency)}`,
    );
    const quantity = createElement(
      'p',
      'cart-details__item-quantity',
      `Quantity: ${item.quantity}`,
    );
    const lineTotal = createElement(
      'p',
      'cart-details__line-total',
      `Item total: ${formatPrice(item.price * item.quantity, item.currency)}`,
    );
    details.append(name, price, quantity, lineTotal);

    const removeButton = createElement(
      'button',
      'cart-details__remove',
    );
    removeButton.type = 'button';
    removeButton.setAttribute('aria-label', `Remove ${item.name} from cart`);

    const removeIcon = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'svg',
    );
    removeIcon.setAttribute('viewBox', '0 0 24 24');
    removeIcon.setAttribute('aria-hidden', 'true');
    removeIcon.setAttribute('focusable', 'false');

    const iconPath = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'path',
    );
    iconPath.setAttribute('d', 'M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6');
    removeIcon.append(iconPath);
    removeButton.append(removeIcon);

    removeButton.addEventListener('click', () => {
      try {
        const updatedCart = cart.filter((_, itemIndex) => itemIndex !== index);
        window.localStorage.setItem(
          CART_STORAGE_KEY,
          JSON.stringify(updatedCart),
        );
        window.dispatchEvent(new Event(CART_UPDATED_EVENT));
        decorate(block);
      } catch (error) {
        console.error('Unable to remove cart item:', error);
        const removeError = createElement(
          'p',
          'cart-details__message cart-details__message--error',
          'Unable to remove this item. Please try again.',
        );
        removeError.setAttribute('role', 'alert');
        block.prepend(removeError);
      }
    });

    row.append(details, removeButton);
    list.append(row);
  });

  const summary = createElement('section', 'cart-details__summary');
  const count = createElement(
    'p',
    'cart-details__item-count',
    `Total items: ${itemCount}`,
  );
  const total = createElement(
    'p',
    'cart-details__total',
    `Order total: ${formatPrice(orderTotal)}`,
  );
  const actions = createElement('div', 'cart-details__actions');
  const placeOrderButton = createElement(
    'button',
    'cart-details__button',
    'Proceed to Order',
  );
  placeOrderButton.type = 'button';

  const cancelButton = createElement(
    'button',
    'cart-details__button cart-details__button--secondary',
    'Cancel Order',
  );
  cancelButton.type = 'button';

  const message = createElement('p', 'cart-details__message');
  message.setAttribute('role', 'status');
  message.setAttribute('aria-live', 'polite');

  actions.append(placeOrderButton, cancelButton);
  summary.append(count, total, actions, message);
  block.append(list, summary);

  placeOrderButton.addEventListener('click', () => {
    if (placeOrderButton.disabled) return;
    window.location.assign('/account/');
  });

  cancelButton.addEventListener('click', () => {
    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
      window.dispatchEvent(new Event(CART_UPDATED_EVENT));
      window.location.assign(PRODUCT_LIST_PAGE);
    } catch (error) {
      console.error('Unable to cancel order:', error);
      message.className = 'cart-details__message cart-details__message--error';
      message.textContent = 'Unable to clear the cart. Please try again.';
    }
  });
}
