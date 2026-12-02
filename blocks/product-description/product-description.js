import { createOptimizedPicture } from '../../scripts/aem.js';
import { CART_STORAGE_KEY } from '../../scripts/constant.js';

const PRODUCT_INDEX_URL = '/products.json?offset=0&limit=1000';
const PRODUCT_IMAGE_BREAKPOINTS = [
  { media: '(min-width: 900px)', width: '800' },
  { width: '400' },
];

function createElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) {
    element.className = className;
  }

  if (text !== undefined && text !== null) {
    element.textContent = text;
  }

  return element;
}

function formatPrice(price, currency = 'INR') {
  const numericPrice = Number(price);

  if (Number.isNaN(numericPrice)) {
    return price;
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(numericPrice);
}

function renderError(block, message) {
  block.replaceChildren();

  const error = createElement(
    'p',
    'product-description__error',
    message,
  );

  error.setAttribute('role', 'alert');
  block.append(error);
}

function getProductValue(product, name) {
  const key = Object.keys(product)
    .find((field) => field.toLowerCase() === name.toLowerCase());
  return key ? String(product[key] ?? '').trim() : '';
}

function getBlockValue(block, name) {
  const row = [...block.querySelectorAll(':scope > div')].find(
    (element) => element.children[0]?.textContent.trim().toLowerCase()
      === name.toLowerCase(),
  );
  return row?.children[1]?.textContent.trim() || '';
}

function addProductToCart(product, productId, quantity) {
  const itemId = String(product.id ?? product.sku ?? productId);
  const storedCart = window.localStorage.getItem(CART_STORAGE_KEY);
  const cart = storedCart ? JSON.parse(storedCart) : [];

  if (!Array.isArray(cart)) {
    throw new Error('Saved cart data is invalid.');
  }

  const existingItem = cart.find((item) => item && String(item.id) === itemId);

  if (existingItem) {
    const existingQuantity = Number(existingItem.quantity);
    if (!Number.isInteger(existingQuantity) || existingQuantity < 1) {
      throw new Error('Saved cart item has an invalid quantity.');
    }
    existingItem.quantity = existingQuantity + quantity;
  } else {
    cart.push({
      id: itemId,
      name: product.name || product.title || 'Untitled product',
      price: product.price,
      currency: product.currency || 'INR',
      image: product.image || '',
      quantity,
    });
  }

  window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  window.dispatchEvent(new Event('eds-cart-updated'));
}

export default async function decorate(block) {
  const productId = new URLSearchParams(window.location.search)
    .get('id')
    ?.trim() || '';
  const sku = block.textContent.trim();
  const authoredStatus = getBlockValue(block, 'status');
  const currentPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();

  block.setAttribute('aria-busy', 'true');

  try {
    const response = await fetch(PRODUCT_INDEX_URL);

    if (!response.ok) {
      throw new Error(`Product request failed: ${response.status}`);
    }

    const json = await response.json();
    const products = Array.isArray(json.data) ? json.data : json.data?.data;
    if (!Array.isArray(products)) {
      throw new Error('Invalid product JSON format.');
    }

    const product = products.find(
      (item) => {
        if (productId) {
          return getProductValue(item, 'id').toLowerCase()
            === productId.toLowerCase();
        }

        const itemSku = getProductValue(item, 'sku');
        if (itemSku && sku && itemSku.toLowerCase() === sku.toLowerCase()) {
          return true;
        }

        const itemPath = getProductValue(item, 'path') || getProductValue(item, 'link');
        return itemPath
          && new URL(itemPath, window.location.origin).pathname
            .replace(/\/+$/, '')
            .toLowerCase() === currentPath;
      },
    );

    if (!product) {
      renderError(
        block,
        productId
          ? `Product not found for ID: ${productId}`
          : `Product not found for path: ${window.location.pathname}`,
      );
      return;
    }

    const productStatus = (
      String(product.status ?? '').trim() || authoredStatus
    ).toLowerCase();
    const hasProductStatus = productStatus !== '';
    const hasStock = product.stock !== undefined
      && product.stock !== null
      && String(product.stock).trim() !== '';
    const stock = Number(product.stock || 0);
    const isAvailable = hasProductStatus
      ? productStatus === 'available'
      : !hasStock || stock > 0;
    const titleText = product.name || product.title || 'Untitled product';

    const card = createElement('article', 'product-description__card');

    const media = createElement('div', 'product-description__media');
    const picture = createOptimizedPicture(
      product.image,
      product.imageAlt || titleText,
      true,
      PRODUCT_IMAGE_BREAKPOINTS,
    );
    const image = picture.querySelector('img');
    image.className = 'product-description__image';
    image.width = 700;
    image.height = 700;
    image.fetchPriority = 'high';

    media.append(picture);

    const content = createElement(
      'div',
      'product-description__content',
    );

    const category = createElement(
      'p',
      'product-description__category',
      product.category,
    );

    const title = createElement(
      'h2',
      'product-description__title',
      titleText,
    );

    const price = createElement(
      'p',
      'product-description__price',
      formatPrice(product.price, product.currency),
    );

    const description = createElement(
      'p',
      'product-description__text',
      product.description,
    );

    let statusText;
    if (hasProductStatus) {
      statusText = isAvailable ? 'Available' : 'Out of stock';
    } else {
      statusText = isAvailable ? `${stock} items in stock` : 'Out of stock';
    }
    const status = createElement(
      'p',
      `product-description__stock ${
        isAvailable
          ? 'product-description__stock--available'
          : 'product-description__stock--unavailable'
      }`,
      statusText,
    );

    const purchase = createElement('div', 'product-description__purchase');
    const quantityControl = createElement(
      'div',
      'product-description__quantity',
    );
    quantityControl.setAttribute('role', 'group');
    quantityControl.setAttribute('aria-label', 'Product quantity');

    const decreaseButton = createElement(
      'button',
      'product-description__quantity-button',
      '-',
    );
    decreaseButton.type = 'button';
    decreaseButton.setAttribute('aria-label', 'Decrease quantity');

    const quantityInput = createElement('input', 'product-description__quantity-input');
    quantityInput.type = 'number';
    quantityInput.min = '1';
    quantityInput.step = '1';
    quantityInput.value = '1';
    quantityInput.setAttribute('aria-label', 'Quantity');
    if (hasStock && stock > 0) {
      quantityInput.max = String(Math.floor(stock));
    }

    const increaseButton = createElement(
      'button',
      'product-description__quantity-button',
      '+',
    );
    increaseButton.type = 'button';
    increaseButton.setAttribute('aria-label', 'Increase quantity');

    const addButton = createElement(
      'button',
      'product-description__button',
      'Add to Cart',
    );
    addButton.type = 'button';
    addButton.disabled = !isAvailable;

    const cartMessage = createElement(
      'p',
      'product-description__cart-message',
    );
    cartMessage.setAttribute('role', 'status');
    cartMessage.setAttribute('aria-live', 'polite');

    const updateQuantity = () => {
      const requestedQuantity = Number(quantityInput.value);
      const maxQuantity = hasStock ? Math.max(1, Math.floor(stock)) : Infinity;
      const quantity = Number.isFinite(requestedQuantity)
        ? Math.min(maxQuantity, Math.max(1, Math.floor(requestedQuantity)))
        : 1;

      quantityInput.value = String(quantity);
      decreaseButton.disabled = quantity <= 1 || !isAvailable;
      increaseButton.disabled = quantity >= maxQuantity || !isAvailable;
    };

    decreaseButton.addEventListener('click', () => {
      quantityInput.value = String(Number(quantityInput.value) - 1);
      updateQuantity();
    });
    increaseButton.addEventListener('click', () => {
      quantityInput.value = String(Number(quantityInput.value) + 1);
      updateQuantity();
    });
    quantityInput.addEventListener('change', updateQuantity);
    addButton.addEventListener('click', () => {
      updateQuantity();

      try {
        const quantity = Number(quantityInput.value);
        addProductToCart(product, productId, quantity);
        cartMessage.classList.remove('product-description__cart-message--error');
        cartMessage.textContent = `${quantity} ${
          quantity === 1 ? 'item' : 'items'
        } added to cart.`;
      } catch (error) {
        console.error('Unable to add product to cart:', error);
        cartMessage.classList.add('product-description__cart-message--error');
        cartMessage.textContent = 'Unable to add this product to your cart. Please try again.';
      }
    });

    quantityControl.append(decreaseButton, quantityInput, increaseButton);
    purchase.append(quantityControl, addButton);
    updateQuantity();

    content.append(category, title, price, description);
    if (hasProductStatus || hasStock) content.append(status);
    content.append(purchase);
    content.append(cartMessage);

    card.append(media, content);
    block.replaceChildren(card);
  } catch (error) {
    console.error('Could not load product:', error);

    renderError(
      block,
      'Product information is temporarily unavailable.',
    );
  } finally {
    block.removeAttribute('aria-busy');
  }
}
