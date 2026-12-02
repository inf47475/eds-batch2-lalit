import {
  ORDERS_STORAGE_KEY,
  WISHLIST_STORAGE_KEY,
  WISHLIST_UPDATED_EVENT,
} from '../../scripts/constant.js';

let removeWishlistListeners = () => {};

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function formatPrice(price, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(price);
}

function readOrders() {
  const savedOrders = window.localStorage.getItem(ORDERS_STORAGE_KEY);
  if (!savedOrders) return [];

  const orders = JSON.parse(savedOrders);
  if (!Array.isArray(orders)) {
    throw new Error('Saved order history is invalid.');
  }

  return orders.map((order) => {
    if (!order || typeof order.orderId !== 'string' || !order.orderId.trim()
      || !Number.isFinite(Date.parse(order.placedAt))
      || !Array.isArray(order.items) || order.items.length === 0) {
      throw new Error('An order has invalid details.');
    }

    const items = order.items.map((item) => {
      const quantity = Number(item && item.quantity);
      const unitPrice = Number(item && item.unitPrice);
      const lineTotal = Number(item && item.lineTotal);
      const currency = (item && (item.currency || order.currency)) || 'INR';

      if (!item || typeof item.name !== 'string' || !item.name.trim()
        || !Number.isInteger(quantity) || quantity < 1
        || !Number.isFinite(unitPrice) || unitPrice < 0
        || !Number.isFinite(lineTotal) || lineTotal < 0) {
        throw new Error('An order item has invalid details.');
      }

      formatPrice(0, currency);
      return {
        name: item.name,
        image: typeof item.image === 'string' ? item.image : '',
        quantity,
        unitPrice,
        lineTotal,
        currency,
      };
    });

    const currency = order.currency || 'INR';
    const totalPrice = Number(order.totalPrice);
    if (!Number.isFinite(totalPrice) || totalPrice < 0) {
      throw new Error('An order total is invalid.');
    }
    formatPrice(0, currency);

    return {
      orderId: order.orderId,
      placedAt: order.placedAt,
      status: typeof order.status === 'string' && order.status
        ? order.status
        : 'Processing',
      totalPrice,
      currency,
      items,
    };
  });
}

function removeOrder(orderId) {
  const savedOrders = window.localStorage.getItem(ORDERS_STORAGE_KEY);
  if (!savedOrders) {
    throw new Error('Saved order history is missing.');
  }

  const orders = JSON.parse(savedOrders);
  if (!Array.isArray(orders)) {
    throw new Error('Saved order history is invalid.');
  }

  const orderIndex = orders.findIndex((order) => order?.orderId === orderId);
  if (orderIndex === -1) {
    throw new Error('Order was not found in saved history.');
  }

  orders.splice(orderIndex, 1);
  window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
}

function readWishlist() {
  const savedWishlist = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
  if (!savedWishlist) return [];

  const wishlist = JSON.parse(savedWishlist);
  if (!Array.isArray(wishlist)) {
    throw new Error('Saved wishlist data is invalid.');
  }

  return wishlist.map((item) => {
    if (!item || typeof item.id !== 'string' || !item.id.trim()
      || typeof item.name !== 'string' || !item.name.trim()) {
      throw new Error('A wishlist item has invalid product details.');
    }

    const price = item.price === null || item.price === ''
      || item.price === undefined
      ? null
      : Number(item.price);
    const currency = typeof item.currency === 'string' && item.currency
      ? item.currency
      : 'INR';

    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      throw new Error('A wishlist item has an invalid price.');
    }
    if (price !== null) formatPrice(0, currency);

    return {
      id: item.id,
      name: item.name,
      image: typeof item.image === 'string' ? item.image : '',
      price,
      currency,
      size: typeof item.size === 'string' ? item.size : '',
      path: typeof item.path === 'string' ? item.path : '',
    };
  });
}

function getSafeURL(value) {
  if (!value) return '';
  const url = new URL(value, window.location.origin);
  return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
}

function renderWishlist(panel) {
  panel.replaceChildren();

  try {
    const wishlist = readWishlist();
    if (wishlist.length === 0) {
      panel.append(createElement(
        'p',
        'user-account-empty',
        'Your wishlist is empty. Add products to your wishlist to see them here.',
      ));
      return;
    }

    const list = createElement('ul', 'user-account-wishlist');
    wishlist.forEach((item) => {
      const card = createElement('li', 'user-account-wishlist-item');
      if (item.image) {
        const imageURL = getSafeURL(item.image);
        if (imageURL) {
          const image = createElement('img', 'user-account-wishlist-image');
          image.src = imageURL;
          image.alt = item.name;
          image.loading = 'lazy';
          card.append(image);
        }
      }

      const content = createElement('div', 'user-account-wishlist-content');
      content.append(createElement('h3', 'user-account-product-name', item.name));
      if (item.size) {
        content.append(createElement('p', 'user-account-wishlist-size', `Size: ${item.size}`));
      }
      if (item.price !== null) {
        content.append(createElement(
          'p',
          'user-account-wishlist-price',
          formatPrice(item.price, item.currency),
        ));
      }

      const actions = createElement('div', 'user-account-wishlist-actions');
      const productURL = getSafeURL(item.path);
      if (productURL) {
        const productLink = createElement(
          'a',
          'user-account-wishlist-link',
          'View product',
        );
        productLink.href = productURL;
        actions.append(productLink);
      }

      const removeButton = createElement(
        'button',
        'user-account-wishlist-remove',
        'Remove',
      );
      removeButton.type = 'button';
      removeButton.setAttribute(
        'aria-label',
        `Remove ${item.name} from wishlist`,
      );
      removeButton.addEventListener('click', () => {
        try {
          const currentWishlist = readWishlist();
          const itemIndex = currentWishlist.findIndex(
            (savedItem) => savedItem.id === item.id,
          );
          if (itemIndex === -1) {
            throw new Error('Wishlist item was not found.');
          }

          currentWishlist.splice(itemIndex, 1);
          window.localStorage.setItem(
            WISHLIST_STORAGE_KEY,
            JSON.stringify(currentWishlist),
          );
          window.dispatchEvent(new Event(WISHLIST_UPDATED_EVENT));
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error('Unable to remove wishlist item:', error);
          const message = createElement(
            'p',
            'user-account-error',
            'Unable to remove this wishlist item. Please try again.',
          );
          message.setAttribute('role', 'alert');
          panel.prepend(message);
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
    const message = createElement(
      'p',
      'user-account-error',
      'Unable to load your wishlist. Please try again later.',
    );
    message.setAttribute('role', 'alert');
    panel.append(message);
  }
}

function renderOrderDetails(order, orderIndex) {
  const details = createElement('div', 'user-account-order-details');
  details.id = `user-account-order-details-${orderIndex}`;
  details.hidden = true;

  const items = createElement('ul', 'user-account-order-lines');
  order.items.forEach((item) => {
    const line = createElement('li', 'user-account-order-line');
    const name = createElement('h4', 'user-account-product-name', item.name);
    const quantity = createElement(
      'p',
      'user-account-product-quantity',
      `Quantity: ${item.quantity}`,
    );
    const price = createElement(
      'p',
      'user-account-product-price',
      `Unit price: ${formatPrice(item.unitPrice, item.currency)}`,
    );
    const total = createElement(
      'p',
      'user-account-product-total',
      `Item total: ${formatPrice(item.lineTotal, item.currency)}`,
    );
    line.append(name, quantity, price, total);
    items.append(line);
  });

  const total = createElement(
    'p',
    'user-account-order-total',
    `Order total: ${formatPrice(order.totalPrice, order.currency)}`,
  );
  details.append(items, total);
  return details;
}

function renderOrderCard(order, orderIndex, onDelete) {
  const card = createElement('article', 'user-account-order');
  const header = createElement('div', 'user-account-order-header');
  const orderNumber = createElement(
    'h3',
    'user-account-order-number',
    `Order #${order.orderId}`,
  );
  const status = createElement(
    'span',
    'user-account-order-status',
    order.status,
  );
  header.append(orderNumber, status);

  const summary = createElement('div', 'user-account-order-summary');
  const firstItem = order.items[0];
  if (firstItem.image) {
    const imageURL = getSafeURL(firstItem.image);
    if (imageURL) {
      const image = createElement('img', 'user-account-order-image');
      image.src = imageURL;
      image.alt = firstItem.name;
      image.loading = 'lazy';
      summary.append(image);
    }
  }

  const summaryContent = createElement('div', 'user-account-order-content');
  const productName = createElement(
    'h4',
    'user-account-product-name',
    firstItem.name,
  );
  const quantity = createElement(
    'p',
    'user-account-product-quantity',
    `Quantity: ${firstItem.quantity}`,
  );
  const placedAt = createElement(
    'p',
    'user-account-order-date',
    `Placed on ${new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(order.placedAt))}`,
  );
  summaryContent.append(productName, quantity);
  if (order.items.length > 1) {
    summaryContent.append(createElement(
      'p',
      'user-account-order-more',
      `+ ${order.items.length - 1} more ${
        order.items.length === 2 ? 'item' : 'items'
      }`,
    ));
  }
  summaryContent.append(placedAt);

  const details = renderOrderDetails(order, orderIndex);
  const detailsButton = createElement(
    'button',
    'user-account-order-details-button',
    'View Details',
  );
  detailsButton.type = 'button';
  detailsButton.setAttribute('aria-controls', details.id);
  detailsButton.setAttribute('aria-expanded', 'false');
  detailsButton.addEventListener('click', () => {
    const expanded = detailsButton.getAttribute('aria-expanded') === 'true';
    detailsButton.setAttribute('aria-expanded', String(!expanded));
    detailsButton.textContent = expanded ? 'View Details' : 'Hide Details';
    details.hidden = expanded;
  });

  const deleteButton = createElement(
    'button',
    'user-account-order-delete-button',
    'Delete',
  );
  deleteButton.type = 'button';
  deleteButton.setAttribute('aria-label', `Delete order ${order.orderId}`);

  const actions = createElement('div', 'user-account-order-actions');
  actions.append(detailsButton, deleteButton);

  const deleteError = createElement('p', 'user-account-order-delete-error');
  deleteError.setAttribute('role', 'alert');
  deleteError.hidden = true;

  deleteButton.addEventListener('click', () => {
    onDelete(order.orderId, deleteError);
  });

  summary.append(summaryContent, actions);
  card.append(header, summary, details, deleteError);
  return card;
}

function renderOrderHistory(ordersList) {
  const handleDelete = (orderId, deleteError) => {
    try {
      removeOrder(orderId);
      ordersList.replaceChildren();
      renderOrderHistory(ordersList);
    } catch (error) {
      console.error('Unable to delete order:', error);
      deleteError.hidden = false;
      deleteError.textContent = 'Unable to delete this order. Please try again.';
    }
  };

  try {
    const orders = readOrders();
    if (orders.length === 0) {
      ordersList.append(createElement(
        'p',
        'user-account-empty',
        'No orders yet. Your order history will appear here after checkout.',
      ));
      return;
    }

    orders.forEach((order, index) => {
      ordersList.append(renderOrderCard(order, index, handleDelete));
    });
  } catch (error) {
    console.error('Unable to load order history:', error);
    const errorMessage = createElement(
      'p',
      'user-account-error',
      'Unable to load your order history. Please try again later.',
    );
    errorMessage.setAttribute('role', 'alert');
    ordersList.append(errorMessage);
  }
}

function selectTab(tabs, panels, selectedIndex, focus = false) {
  tabs.forEach((tab, index) => {
    const selected = index === selectedIndex;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    panels[index].hidden = !selected;
  });
  if (focus) tabs[selectedIndex].focus();
}

function createAccountTabs(ordersList, wishlistPanel) {
  const tabList = createElement('div', 'user-account-tablist');
  tabList.setAttribute('role', 'tablist');
  tabList.setAttribute('aria-label', 'Account sections');

  const ordersTab = createElement('button', 'user-account-tab', 'Order History');
  const wishlistTab = createElement('button', 'user-account-tab', 'Wishlist');
  const tabs = [ordersTab, wishlistTab];
  const panels = [ordersList, wishlistPanel];

  tabs.forEach((tab, index) => {
    tab.type = 'button';
    tab.id = `user-account-tab-${index}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', `user-account-panel-${index}`);
    tab.setAttribute('aria-selected', String(index === 0));
    tab.tabIndex = index === 0 ? 0 : -1;
    tab.addEventListener('click', () => selectTab(tabs, panels, index));
    tab.addEventListener('keydown', (event) => {
      let nextIndex;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = tabs.length - 1;
      if (nextIndex !== undefined) {
        event.preventDefault();
        selectTab(tabs, panels, nextIndex, true);
      }
    });
    tabList.append(tab);

    const panel = panels[index];
    panel.id = `user-account-panel-${index}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.tabIndex = 0;
    panel.hidden = index !== 0;
  });

  const tabsWrapper = createElement('div', 'user-account-tabs');
  tabsWrapper.append(tabList, ordersList, wishlistPanel);
  return tabsWrapper;
}

function watchWishlist(panel) {
  removeWishlistListeners();

  const update = () => renderWishlist(panel);
  const onStorage = (event) => {
    if (!event.key || event.key === WISHLIST_STORAGE_KEY) update();
  };
  window.addEventListener(WISHLIST_UPDATED_EVENT, update);
  window.addEventListener('storage', onStorage);
  removeWishlistListeners = () => {
    window.removeEventListener(WISHLIST_UPDATED_EVENT, update);
    window.removeEventListener('storage', onStorage);
  };
}

function hideAccountIntro(block) {
  const accountSection = block.closest('.section');
  const introSection = accountSection?.previousElementSibling;
  if (introSection?.querySelector('#my-order-history')) {
    introSection.hidden = true;
  }
}

export default function decorate(block) {
  hideAccountIntro(block);
  block.replaceChildren();

  const page = createElement('div', 'user-account-page');
  const heading = createElement('h1', 'user-account-title', 'My Account');
  const subtitle = createElement(
    'p',
    'user-account-subtitle',
    'View your orders and manage your wishlist.',
  );
  const ordersList = createElement('section', 'user-account-orders');
  const wishlistPanel = createElement('section', 'user-account-wishlist-panel');

  renderOrderHistory(ordersList);
  renderWishlist(wishlistPanel);
  page.append(
    heading,
    subtitle,
    createAccountTabs(ordersList, wishlistPanel),
  );
  block.append(page);
  watchWishlist(wishlistPanel);
}
