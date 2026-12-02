import {
  CART_STORAGE_KEY,
  CART_UPDATED_EVENT,
  ORDERS_STORAGE_KEY,
  WISHLIST_STORAGE_KEY,
  WISHLIST_UPDATED_EVENT,
} from '../../scripts/constant.js';

const ORDER_HISTORY_PATH = '/account/order';

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createIcon(path, viewBox = '0 0 24 24') {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', viewBox);
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  const iconPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  iconPath.setAttribute('d', path);
  icon.append(iconPath);
  return icon;
}

function formatPrice(price, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(price);
}

function readCart() {
  const savedCart = window.localStorage.getItem(CART_STORAGE_KEY);
  if (!savedCart) return [];

  const cart = JSON.parse(savedCart);
  if (!Array.isArray(cart)) {
    throw new Error('Saved cart data is invalid.');
  }

  return cart.map((item) => {
    const price = Number(item && item.price);
    const quantity = Number(item && item.quantity);
    if (!item || typeof item.name !== 'string' || !item.name.trim()
      || !Number.isFinite(price) || price < 0
      || !Number.isInteger(quantity) || quantity < 1) {
      throw new Error('A saved cart item has invalid product details.');
    }

    return {
      id: String(item.id ?? item.sku ?? ''),
      name: item.name,
      image: typeof item.image === 'string' ? item.image : '',
      price,
      currency: typeof item.currency === 'string' && item.currency
        ? item.currency
        : 'INR',
      quantity,
    };
  });
}

function createOrder(cart, customer) {
  const items = cart.map((item) => ({
    productId: item.id,
    name: item.name,
    quantity: item.quantity,
    unitPrice: item.price,
    lineTotal: item.price * item.quantity,
    currency: item.currency,
    image: item.image,
  }));
  return {
    orderId: `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    placedAt: new Date().toISOString(),
    status: 'Order Placed',
    customer,
    itemCount: items.reduce((count, item) => count + item.quantity, 0),
    totalPrice: items.reduce((total, item) => total + item.lineTotal, 0),
    currency: 'INR',
    items,
  };
}

function saveOrder(order) {
  const savedOrders = window.localStorage.getItem(ORDERS_STORAGE_KEY);
  const orders = savedOrders ? JSON.parse(savedOrders) : [];
  if (!Array.isArray(orders)) {
    throw new Error('Saved order history is invalid.');
  }

  orders.unshift(order);
  window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
}

function renderOrderConfirmation(page, order) {
  const confirmation = createElement('section', 'account-confirmation');
  confirmation.setAttribute('aria-labelledby', 'account-confirmation-title');
  const heading = createElement(
    'h1',
    'account-title account-confirmation-title',
    'Order placed successfully!',
  );
  heading.id = 'account-confirmation-title';
  heading.tabIndex = -1;

  const message = createElement('p', 'account-confirmation-message');
  message.setAttribute('role', 'status');
  message.setAttribute('aria-live', 'polite');

  const orderHistoryLink = createElement(
    'a',
    'account-button account-confirmation-link',
    'View Order History',
  );
  orderHistoryLink.href = ORDER_HISTORY_PATH;
  const arrow = createIcon('M5 12h14m-7-7 7 7-7 7');
  arrow.classList.add('account-confirmation-arrow');
  orderHistoryLink.append(arrow);

  confirmation.append(heading, message, orderHistoryLink);
  page.classList.add('account-page--success');
  page.replaceChildren(confirmation);
  message.append(
    document.createTextNode('Your order was placed successfully. Order ID: '),
    createElement('strong', 'account-confirmation-order-id', order.orderId),
  );
  heading.focus();
}

function appendField(form, labelText, name, type, autocomplete) {
  const wrapper = createElement('div', 'account-form-field');
  const label = createElement('label', '', labelText);
  const input = type === 'textarea'
    ? document.createElement('textarea')
    : document.createElement('input');
  input.name = name;
  input.required = true;
  input.autocomplete = autocomplete;
  if (type === 'textarea') {
    input.rows = 3;
    input.maxLength = 500;
  } else {
    input.type = type;
  }
  label.htmlFor = `account-${name}`;
  input.id = label.htmlFor;
  wrapper.append(label, input);
  form.append(wrapper);
  return input;
}

function renderCheckout(block) {
  block.replaceChildren();
  const page = createElement('div', 'account-page account-page--checkout');
  page.append(
    createElement('h1', 'account-title', 'Checkout'),
    createElement(
      'p',
      'account-subtitle',
      'Enter your delivery details to place your order.',
    ),
  );

  let cart;
  try {
    cart = readCart();
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to load checkout cart:', error);
    const errorMessage = createElement(
      'p',
      'account-error',
      'Unable to load your cart. Please return to the cart and try again.',
    );
    errorMessage.setAttribute('role', 'alert');
    page.append(errorMessage);
    block.append(page);
    return;
  }

  if (cart.length === 0) {
    page.append(
      createElement('p', 'account-empty', 'Your cart is empty.'),
    );
    const cartLink = createElement('a', 'account-button account-button--secondary', 'Return to cart');
    cartLink.href = '/cart-details';
    page.append(cartLink);
    block.append(page);
    return;
  }

  const form = createElement('form', 'account-checkout-form');
  form.id = 'account-checkout-form';
  const details = createElement('section', 'account-checkout-details');
  details.append(createElement('h2', 'account-section-title', 'Delivery details'));
  appendField(form, 'Full name', 'name', 'text', 'name');
  appendField(form, 'Email', 'email', 'email', 'email');
  appendField(form, 'Phone', 'phone', 'tel', 'tel');
  const phone = form.querySelector('#account-phone');
  phone.title = 'Enter a valid phone number.';
  phone.addEventListener('input', () => {
    const validPhone = /^[+0-9() .-]{7,20}$/.test(phone.value.trim());
    phone.setCustomValidity(validPhone ? '' : 'Enter a valid phone number.');
  });
  appendField(form, 'Delivery address', 'address', 'textarea', 'street-address');
  details.append(form);

  const review = createElement('section', 'account-checkout-review');
  review.append(createElement('h2', 'account-section-title', 'Your order'));
  const list = createElement('ul', 'account-checkout-items');
  cart.forEach((item) => {
    const row = createElement('li', 'account-checkout-item');
    const itemText = createElement(
      'div',
      'account-checkout-item-content',
    );
    itemText.append(
      createElement('h3', 'account-checkout-item-name', item.name),
      createElement(
        'p',
        'account-checkout-item-meta',
        `${item.quantity} × ${formatPrice(item.price, item.currency)}`,
      ),
    );
    row.append(
      itemText,
      createElement(
        'p',
        'account-checkout-item-total',
        formatPrice(item.price * item.quantity, item.currency),
      ),
    );
    list.append(row);
  });

  const total = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const orderTotal = createElement(
    'p',
    'account-checkout-total',
    `Order total: ${formatPrice(total)}`,
  );
  const submit = createElement('button', 'account-button', 'Place order');
  submit.type = 'submit';
  submit.setAttribute('form', form.id);
  const message = createElement('p', 'account-message');
  message.setAttribute('role', 'status');
  message.setAttribute('aria-live', 'polite');
  const actions = createElement('div', 'account-checkout-actions');
  const back = createElement(
    'a',
    'account-button account-button--secondary',
    'Return to cart',
  );
  back.href = '/cart-details';
  actions.append(back, submit);
  review.append(list, orderTotal, actions, message);
  page.append(details, review);
  block.append(page);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity() || submit.disabled) return;
    submit.disabled = true;

    const customer = {
      name: form.elements.name.value.trim(),
      email: form.elements.email.value.trim(),
      phone: form.elements.phone.value.trim(),
      address: form.elements.address.value.trim(),
    };

    try {
      const order = createOrder(cart, customer);
      saveOrder(order);
      try {
        window.localStorage.removeItem(CART_STORAGE_KEY);
        window.dispatchEvent(new Event(CART_UPDATED_EVENT));
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error('Order was saved, but the cart could not be cleared:', error);
      }
      renderOrderConfirmation(page, order);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Unable to save order:', error);
      message.className = 'account-message account-message--error';
      message.textContent = 'Unable to save your order. Your cart is unchanged. Please try again.';
      submit.disabled = false;
    }
  });
}

function readOrders() {
  const savedOrders = window.localStorage.getItem(ORDERS_STORAGE_KEY);
  if (!savedOrders) return [];

  const orders = JSON.parse(savedOrders);
  if (!Array.isArray(orders)) {
    throw new Error('Saved order history is invalid.');
  }

  return orders.map((order) => {
    if (!order || typeof order.orderId !== 'string'
      || !Number.isFinite(Date.parse(order.placedAt))
      || !Array.isArray(order.items) || order.items.length === 0) {
      throw new Error('A saved order has invalid details.');
    }
    const items = order.items.map((item) => {
      const quantity = Number(item && item.quantity);
      const unitPrice = Number(item && item.unitPrice);
      const lineTotal = Number(item && item.lineTotal);
      if (!item || typeof item.name !== 'string' || !item.name.trim()
        || !Number.isInteger(quantity) || quantity < 1
        || !Number.isFinite(unitPrice) || unitPrice < 0
        || !Number.isFinite(lineTotal) || lineTotal < 0) {
        throw new Error('An order item has invalid details.');
      }
      return {
        name: item.name,
        image: typeof item.image === 'string' ? item.image : '',
        quantity,
        unitPrice,
        lineTotal,
        currency: item.currency || order.currency || 'INR',
      };
    });

    return {
      orderId: order.orderId,
      placedAt: order.placedAt,
      status: typeof order.status === 'string' && order.status
        ? order.status
        : 'Order Placed',
      totalPrice: Number(order.totalPrice),
      currency: order.currency || 'INR',
      customer: order.customer && typeof order.customer === 'object'
        ? order.customer
        : {},
      items,
    };
  });
}

function readWishlist() {
  const savedWishlist = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
  if (!savedWishlist) return [];
  const wishlist = JSON.parse(savedWishlist);
  if (!Array.isArray(wishlist)) {
    throw new Error('Saved wishlist data is invalid.');
  }
  return wishlist;
}

function safeURL(value) {
  if (!value) return '';
  const url = new URL(value, window.location.origin);
  return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
}

function createIconButton(label, className, path, viewBox = '0 0 24 24') {
  const button = createElement('button', className);
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.append(createIcon(path, viewBox));
  return button;
}

function createIconLink(label, className, path, href) {
  const link = createElement('a', className);
  link.href = href;
  link.setAttribute('aria-label', label);
  link.title = label;
  link.append(createIcon(path));
  return link;
}

const EYE_ICON_PATH = 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm10 3.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z';
const TRASH_ICON_PATH = 'M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6';

function removeOrder(orderId) {
  const orders = readOrders();
  const index = orders.findIndex((order) => order.orderId === orderId);
  if (index < 0) throw new Error('Order was not found.');
  orders.splice(index, 1);
  window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
}

function renderOrderCard(order, index, refresh) {
  const card = createElement('article', 'account-order');
  const header = createElement('div', 'account-order-header');
  header.append(
    createElement('h3', 'account-order-number', `Order #${order.orderId}`),
    createElement('span', 'account-order-status', order.status),
  );
  const summary = createElement('div', 'account-order-summary');
  const firstItem = order.items[0];
  const imageURL = safeURL(firstItem.image);
  if (imageURL) {
    const image = createElement('img', 'account-order-image');
    image.src = imageURL;
    image.alt = firstItem.name;
    image.loading = index === 0 ? 'eager' : 'lazy';
    if (index === 0) image.fetchPriority = 'high';
    summary.append(image);
  }

  const summaryContent = createElement('div', 'account-order-content');
  summaryContent.append(
    createElement('h4', 'account-order-item-name', firstItem.name),
    createElement(
      'p',
      'account-order-quantity',
      `Quantity: ${firstItem.quantity}`,
    ),
    createElement(
      'p',
      'account-order-date',
      `Placed on ${new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date(order.placedAt))}`,
    ),
  );
  const actions = createElement('div', 'account-order-actions');
  const details = createElement('section', 'account-order-details');
  details.id = `account-order-details-${index}`;
  details.hidden = true;
  const detailsButton = createIconButton(
    `View details for order ${order.orderId}`,
    'account-icon-button',
    'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm10 3.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
  );
  detailsButton.setAttribute('aria-controls', details.id);
  detailsButton.setAttribute('aria-expanded', 'false');
  detailsButton.addEventListener('click', () => {
    const expanded = detailsButton.getAttribute('aria-expanded') === 'true';
    detailsButton.setAttribute('aria-expanded', String(!expanded));
    details.hidden = expanded;
  });
  const deleteButton = createIconButton(
    `Delete order ${order.orderId}`,
    'account-icon-button account-icon-button--delete',
    'M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6',
  );
  deleteButton.addEventListener('click', () => {
    try {
      removeOrder(order.orderId);
      refresh();
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Unable to delete order:', error);
      const errorMessage = createElement(
        'p',
        'account-error',
        'Unable to delete this order. Please try again.',
      );
      errorMessage.setAttribute('role', 'alert');
      card.append(errorMessage);
    }
  });
  actions.append(detailsButton, deleteButton);
  summary.append(summaryContent, actions);

  const customer = order.customer || {};
  const contact = createElement('div', 'account-order-customer');
  contact.append(createElement('h4', 'account-section-title', 'Delivery details'));
  [
    ['Name', customer.name],
    ['Email', customer.email],
    ['Phone', customer.phone],
    ['Address', customer.address],
  ].forEach(([label, value]) => {
    if (typeof value !== 'string' || !value.trim()) return;
    const field = createElement('p', 'account-order-customer-field');
    field.append(
      createElement('strong', '', `${label}: `),
      document.createTextNode(value),
    );
    contact.append(field);
  });
  const items = createElement('ul', 'account-order-lines');
  order.items.forEach((item) => {
    const line = createElement('li', 'account-order-line');
    line.append(
      createElement('span', '', `${item.name} × ${item.quantity}`),
      createElement(
        'strong',
        '',
        formatPrice(item.lineTotal, item.currency),
      ),
    );
    items.append(line);
  });
  details.append(contact, items, createElement(
    'p',
    'account-order-total',
    `Order total: ${formatPrice(order.totalPrice, order.currency)}`,
  ));
  card.append(header, summary, details);
  return card;
}

function renderOrders(panel) {
  panel.replaceChildren();
  try {
    const orders = readOrders();
    if (orders.length === 0) {
      panel.append(createElement(
        'p',
        'account-empty',
        'No orders yet. Orders you place will appear here.',
      ));
      return;
    }
    const list = createElement('div', 'account-orders');
    orders.forEach((order, index) => {
      list.append(renderOrderCard(order, index, () => renderOrders(panel)));
    });
    panel.append(list);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to load order history:', error);
    const errorMessage = createElement(
      'p',
      'account-error',
      'Unable to load your order history. Please try again later.',
    );
    errorMessage.setAttribute('role', 'alert');
    panel.append(errorMessage);
  }
}

function renderWishlist(panel) {
  panel.replaceChildren();
  try {
    const wishlist = readWishlist();
    if (wishlist.length === 0) {
      panel.append(createElement(
        'p',
        'account-empty',
        'Your wishlist is empty. Add products to your wishlist to see them here.',
      ));
      return;
    }

    const list = createElement('ul', 'account-wishlist');
    wishlist.forEach((item) => {
      const card = createElement('li', 'account-wishlist-item');
      const imageURL = safeURL(item.image);
      if (imageURL) {
        const image = createElement('img', 'account-wishlist-image');
        image.src = imageURL;
        image.alt = item.name || 'Wishlist product';
        image.loading = 'lazy';
        card.append(image);
      }
      const content = createElement('div', 'account-wishlist-content');
      content.append(createElement(
        'h3',
        'account-wishlist-name',
        item.name || 'Product',
      ));
      if (item.size) {
        content.append(createElement('p', '', `Size: ${item.size}`));
      }
      const price = Number(item.price);
      if (Number.isFinite(price) && price >= 0) {
        content.append(createElement(
          'p',
          'account-wishlist-price',
          formatPrice(price, item.currency || 'INR'),
        ));
      }
      const actions = createElement('div', 'account-wishlist-actions');
      const productURL = safeURL(item.path);
      if (productURL) {
        const viewLink = createIconLink(
          `View ${item.name || 'product'}`,
          'account-icon-button',
          EYE_ICON_PATH,
          productURL,
        );
        actions.append(viewLink);
      }
      const removeButton = createElement(
        'button',
        'account-icon-button account-icon-button--delete',
      );
      removeButton.type = 'button';
      removeButton.setAttribute(
        'aria-label',
        `Remove ${item.name || 'product'} from wishlist`,
      );
      removeButton.title = `Remove ${item.name || 'product'} from wishlist`;
      removeButton.append(createIcon(TRASH_ICON_PATH));
      removeButton.addEventListener('click', () => {
        try {
          const currentWishlist = readWishlist();
          const itemIndex = currentWishlist.findIndex(
            (savedItem) => String(savedItem.id) === String(item.id),
          );
          if (itemIndex < 0) throw new Error('Wishlist item was not found.');
          currentWishlist.splice(itemIndex, 1);
          window.localStorage.setItem(
            WISHLIST_STORAGE_KEY,
            JSON.stringify(currentWishlist),
          );
          window.dispatchEvent(new Event(WISHLIST_UPDATED_EVENT));
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error('Unable to remove wishlist item:', error);
          panel.prepend(createElement(
            'p',
            'account-error',
            'Unable to remove this wishlist item. Please try again.',
          ));
        }
      });
      actions.append(removeButton);
      content.append(actions);
      card.append(content);
      list.append(card);
    });
    panel.append(list);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to load wishlist:', error);
    const errorMessage = createElement(
      'p',
      'account-error',
      'Unable to load your wishlist. Please try again later.',
    );
    errorMessage.setAttribute('role', 'alert');
    panel.append(errorMessage);
  }
}

function setupTabs(tabList, panels) {
  const tabs = [...tabList.querySelectorAll('[role="tab"]')];
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      tabs.forEach((currentTab, tabIndex) => {
        const selected = index === tabIndex;
        currentTab.setAttribute('aria-selected', String(selected));
        currentTab.tabIndex = selected ? 0 : -1;
        panels[tabIndex].hidden = !selected;
      });
    });
    tab.addEventListener('keydown', (event) => {
      let nextIndex;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = tabs.length - 1;
      if (nextIndex === undefined) return;
      event.preventDefault();
      tabs[nextIndex].focus();
      tabs[nextIndex].click();
    });
  });
}

function renderAccount(block) {
  block.replaceChildren();
  const page = createElement('div', 'account-page');
  page.append(
    createElement('h1', 'account-title', 'My Account'),
    createElement(
      'p',
      'account-subtitle',
      'View your orders and manage your wishlist.',
    ),
  );

  const tabList = createElement('div', 'account-tablist');
  tabList.setAttribute('role', 'tablist');
  tabList.setAttribute('aria-label', 'Account sections');
  const ordersTab = createElement('button', 'account-tab', 'Order History');
  const wishlistTab = createElement('button', 'account-tab', 'Wishlist');
  [ordersTab, wishlistTab].forEach((tab, index) => {
    tab.type = 'button';
    tab.id = `account-tab-${index}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', `account-panel-${index}`);
    tab.setAttribute('aria-selected', String(index === 0));
    tab.tabIndex = index === 0 ? 0 : -1;
    tabList.append(tab);
  });

  const ordersPanel = createElement('section', 'account-panel');
  const wishlistPanel = createElement('section', 'account-panel');
  [ordersPanel, wishlistPanel].forEach((panel, index) => {
    panel.id = `account-panel-${index}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `account-tab-${index}`);
    panel.tabIndex = 0;
    panel.hidden = index !== 0;
  });

  renderOrders(ordersPanel);
  renderWishlist(wishlistPanel);
  setupTabs(tabList, [ordersPanel, wishlistPanel]);
  page.append(tabList, ordersPanel, wishlistPanel);
  block.append(page);

  const updateWishlist = () => renderWishlist(wishlistPanel);
  window.addEventListener(WISHLIST_UPDATED_EVENT, updateWishlist);
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key === WISHLIST_STORAGE_KEY) updateWishlist();
    if (!event.key || event.key === ORDERS_STORAGE_KEY) renderOrders(ordersPanel);
  });
}

export default function decorate(block) {
  const accountPath = window.location.pathname.replace(/\/+$/, '') || '/';
  if (accountPath === '/account') {
    renderCheckout(block);
  } else {
    renderAccount(block);
  }
}
