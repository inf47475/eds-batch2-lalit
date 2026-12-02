import { createOptimizedPicture } from '../../scripts/aem.js';
import {
  PRODUCT_COUNT_LIMIT,
  WISHLIST_STORAGE_KEY,
  WISHLIST_UPDATED_EVENT,
} from '../../scripts/constant.js';

const PAGE_SIZE = 8;
const DEFAULT_DATA = '/products.json';
const CATEGORY_DATA = '/category.json';
const DEFAULT_LIST_PAGE = '/product-list';
const PRODUCT_DESCRIPTION_PAGE = '/product-description';
const PRODUCT_IMAGE_BREAKPOINTS = [
  { media: '(min-width: 900px)', width: '640' },
  { width: '400' },
];

function getProductCategory(product) {
  const key = Object.keys(product).find((name) => name.toLowerCase() === 'category');
  return key ? String(product[key]).trim() : '';
}

function getProductValue(product, name) {
  const key = Object.keys(product).find((field) => field.toLowerCase() === name);
  return key ? String(product[key] ?? '').trim() : '';
}

function getProductId(product) {
  return getProductValue(product, 'id');
}

function getWishlistId(product) {
  return getProductId(product)
    || getProductValue(product, 'sku')
    || getProductValue(product, 'path')
    || getProductValue(product, 'link');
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

function createWishlistEntry(product) {
  const rawPrice = getProductValue(product, 'price');
  const price = Number(rawPrice);
  const productPath = getProductValue(product, 'path')
    || getProductValue(product, 'link');

  return {
    id: getWishlistId(product),
    name: getProductValue(product, 'name')
      || getProductValue(product, 'title')
      || 'Untitled product',
    image: getProductValue(product, 'image'),
    price: rawPrice && Number.isFinite(price) && price >= 0 ? price : null,
    currency: getProductValue(product, 'currency') || 'INR',
    size: getProductValue(product, 'size'),
    path: productPath,
  };
}

function getCategorySlugFromPath() {
  return window.location.pathname.match(/^\/category\/([^/]+)\/?$/i)?.[1] || '';
}

async function getSelectedCategory() {
  const queryCategory = new URLSearchParams(window.location.search)
    .get('product-list')
    ?.trim() || '';
  if (queryCategory) return queryCategory;

  const categorySlug = getCategorySlugFromPath();
  if (!categorySlug) return '';

  const response = await fetch(CATEGORY_DATA);
  if (!response.ok) {
    throw new Error(`Category request failed with status ${response.status}`);
  }

  const json = await response.json();
  const categories = Array.isArray(json.data) ? json.data : json.data?.data;
  if (!Array.isArray(categories)) {
    throw new Error('Category index response does not contain a category list');
  }

  const category = categories.find((item) => {
    const slug = getProductValue(item, 'slug');
    const link = getProductValue(item, 'link') || getProductValue(item, 'path');
    const linkPath = link
      ? new URL(link, window.location.origin).pathname.replace(/\/+$/, '').toLowerCase()
      : '';
    const currentPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    return slug.toLowerCase() === categorySlug.toLowerCase() || linkPath === currentPath;
  });

  return getProductValue(category || {}, 'name') || categorySlug.replace(/-/g, ' ');
}

function matchesSearch(product, query) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;

  const productText = [
    getProductValue(product, 'title'),
    getProductValue(product, 'name'),
    getProductValue(product, 'size'),
    getProductCategory(product),
    getProductId(product),
    getProductValue(product, 'price'),
  ].join(' ').toLowerCase();

  return terms.every((term) => productText.includes(term));
}

function createButton(label, className) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  return button;
}

async function fetchProductPage(jsonPath, offset, limit) {
  const url = new URL(jsonPath, window.location.origin);
  url.searchParams.set('offset', offset);
  url.searchParams.set('limit', limit);
  const response = await fetch(`${url.pathname}${url.search}`);

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  const json = await response.json();
  const products = Array.isArray(json.data) ? json.data : json.data?.data;
  if (!Array.isArray(products)) {
    throw new Error('Product index response does not contain a product list');
  }

  const total = Number(json.total);
  if (!Number.isFinite(total) || total < 0) {
    throw new Error('Product index response contains an invalid total');
  }

  const responseOffset = Number.isFinite(Number(json.offset))
    ? Number(json.offset)
    : offset;
  if (responseOffset !== offset || (products.length === 0 && offset < total)) {
    throw new Error('Product index returned an invalid page');
  }

  return { products, total };
}

async function fetchProducts(jsonPath) {
  const firstPage = await fetchProductPage(jsonPath, 0, PRODUCT_COUNT_LIMIT);
  const offsets = [];
  for (
    let offset = PRODUCT_COUNT_LIMIT;
    offset < firstPage.total;
    offset += PRODUCT_COUNT_LIMIT
  ) {
    offsets.push(offset);
  }

  const remainingPages = await Promise.all(
    offsets.map((offset) => fetchProductPage(
      jsonPath,
      offset,
      PRODUCT_COUNT_LIMIT,
    )),
  );
  return [firstPage, ...remainingPages].flatMap((page) => page.products);
}

function createProductItem(
  product,
  isWishlisted,
  onWishlistToggle,
  prioritizeImage,
) {
  const item = document.createElement('li');
  item.className = 'product-list-item';
  const productName = getProductValue(product, 'name') || getProductValue(product, 'title');

  const media = document.createElement('div');
  media.className = 'product-list-media';
  const imagePath = getProductValue(product, 'image');
  if (imagePath) {
    const picture = createOptimizedPicture(
      imagePath,
      productName || 'Product image',
      prioritizeImage,
      PRODUCT_IMAGE_BREAKPOINTS,
    );
    const image = picture.querySelector('img');
    image.className = 'product-list-image';
    if (prioritizeImage) image.fetchPriority = 'high';
    media.append(picture);
  }

  const wishlistButton = createButton(
    isWishlisted ? '♥' : '♡',
    'product-list-wishlist',
  );
  wishlistButton.disabled = !getWishlistId(product);
  wishlistButton.setAttribute('aria-pressed', String(isWishlisted));
  wishlistButton.setAttribute(
    'aria-label',
    `${isWishlisted ? 'Remove' : 'Add'} ${productName || 'product'} ${
      isWishlisted ? 'from' : 'to'
    } wishlist`,
  );
  wishlistButton.addEventListener('click', () => {
    onWishlistToggle(product, wishlistButton);
  });
  media.append(wishlistButton);
  item.append(media);

  const content = document.createElement('div');
  content.className = 'product-list-content';

  const title = document.createElement('h3');
  title.textContent = productName || 'Untitled product';

  const size = document.createElement('p');
  size.className = 'product-list-size';
  const sizeLabel = document.createElement('strong');
  sizeLabel.textContent = 'Size: ';
  size.append(sizeLabel, document.createTextNode(product.size || 'Size not specified'));

  const price = document.createElement('p');
  price.className = 'product-list-price';
  price.textContent = product.price
    ? `₹${Number(product.price).toLocaleString('en-IN')}`
    : '';

  content.append(title, size, price);
  item.append(content);

  const checkoutButton = createButton(
    'Shop Now',
    'product-list-checkout',
  );
  const productId = getProductId(product);
  const productPath = getProductValue(product, 'path');
  const productLink = getProductValue(product, 'link');
  checkoutButton.disabled = !productId;
  checkoutButton.addEventListener('click', () => {
    const destination = new URL(
      productPath || productLink || PRODUCT_DESCRIPTION_PAGE,
      window.location.origin,
    );
    window.location.href = destination.href;
  });
  item.append(checkoutButton);

  return item;
}

export default async function decorate(block) {
  const jsonPath = DEFAULT_DATA;

  block.textContent = '';

  const status = document.createElement('p');
  status.className = 'product-list-status';
  status.textContent = 'Loading products…';
  status.setAttribute('role', 'status');

  block.append(status);

  try {
    const selectedCategory = await getSelectedCategory();
    if (selectedCategory) {
      const filterBar = document.createElement('div');
      filterBar.className = 'product-list-filter';
      const heading = document.createElement('h2');
      heading.textContent = selectedCategory;
      const showAll = document.createElement('a');
      showAll.href = getCategorySlugFromPath() ? DEFAULT_LIST_PAGE : window.location.pathname;
      showAll.textContent = 'Show all';
      filterBar.append(heading, showAll);
      block.insertBefore(filterBar, status);
    }

    const products = await fetchProducts(jsonPath);
    const categoryProducts = selectedCategory
      ? products.filter((product) => getProductCategory(product).toLowerCase()
        === selectedCategory.toLowerCase())
      : products;

    const list = document.createElement('ul');
    list.className = 'product-list-items';

    const wishlistStatus = document.createElement('p');
    wishlistStatus.className = 'product-list-wishlist-status';
    wishlistStatus.setAttribute('role', 'status');
    wishlistStatus.setAttribute('aria-live', 'polite');
    wishlistStatus.hidden = true;

    const pagination = document.createElement('nav');
    pagination.className = 'product-list-pagination';
    pagination.setAttribute('aria-label', 'Product pagination');

    const previousButton = createButton(
      '<<',
      'product-list-previous',
    );

    const pageInformation = document.createElement('span');
    pageInformation.className = 'product-list-page-info';
    pageInformation.setAttribute('aria-live', 'polite');

    const nextButton = createButton(
      '>>',
      'product-list-next',
    );

    pagination.append(
      previousButton,
      pageInformation,
      nextButton,
    );

    let currentPage = 1;
    let currentQuery = new URLSearchParams(window.location.search).get('q') || '';
    let totalPages = 0;
    let wishlist = [];
    let wishlistAvailable = true;

    try {
      wishlist = readWishlist();
    } catch (error) {
      wishlistAvailable = false;
      wishlistStatus.hidden = false;
      wishlistStatus.textContent = 'Unable to read your wishlist. Please try again later.';
      wishlistStatus.setAttribute('role', 'alert');
      console.error('Unable to read wishlist:', error);
    }

    let renderPage = () => {};

    const toggleWishlist = (product, button) => {
      try {
        const savedWishlist = readWishlist();
        const entry = createWishlistEntry(product);
        const existingIndex = savedWishlist.findIndex(
          (item) => item && String(item.id) === entry.id,
        );
        const added = existingIndex === -1;

        if (added) {
          savedWishlist.push(entry);
        } else {
          savedWishlist.splice(existingIndex, 1);
        }

        window.localStorage.setItem(
          WISHLIST_STORAGE_KEY,
          JSON.stringify(savedWishlist),
        );
        window.dispatchEvent(new Event(WISHLIST_UPDATED_EVENT));
        wishlist = savedWishlist;
        wishlistAvailable = true;
        wishlistStatus.setAttribute('role', 'status');
        wishlistStatus.hidden = false;
        wishlistStatus.textContent = `${entry.name} ${
          added ? 'added to' : 'removed from'
        } your wishlist.`;
        button.textContent = added ? '♥' : '♡';
        button.setAttribute('aria-pressed', String(added));
        button.setAttribute(
          'aria-label',
          `${added ? 'Remove' : 'Add'} ${entry.name} ${
            added ? 'from' : 'to'
          } wishlist`,
        );
      } catch (error) {
        console.error('Unable to update wishlist:', error);
        wishlistStatus.hidden = false;
        wishlistStatus.setAttribute('role', 'alert');
        wishlistStatus.textContent = 'Unable to update your wishlist. Please try again.';
      }
    };

    renderPage = () => {
      const filteredProducts = categoryProducts.filter(
        (product) => matchesSearch(product, currentQuery),
      );
      totalPages = Math.ceil(filteredProducts.length / PAGE_SIZE);

      if (totalPages === 0) {
        list.hidden = true;
        pagination.hidden = true;
        status.hidden = false;
        if (currentQuery.trim()) {
          status.textContent = `No products match "${currentQuery.trim()}".`;
        } else if (selectedCategory) {
          status.textContent = `No products found in "${selectedCategory}".`;
        } else {
          status.textContent = 'No products are available.';
        }
        return;
      }

      status.hidden = true;
      list.hidden = false;
      pagination.hidden = false;
      currentPage = Math.min(currentPage, totalPages);
      const startIndex = (currentPage - 1) * PAGE_SIZE;
      const endIndex = startIndex + PAGE_SIZE;
      const currentProducts = filteredProducts.slice(startIndex, endIndex);

      list.textContent = '';

      currentProducts.forEach((product, index) => {
        const productId = getWishlistId(product);
        const isWishlisted = wishlist.some(
          (item) => item && String(item.id) === productId,
        );
        const productItem = createProductItem(
          product,
          isWishlisted,
          toggleWishlist,
          index === 0,
        );
        const wishlistButton = productItem.querySelector('.product-list-wishlist');
        wishlistButton.disabled = !wishlistAvailable || !productId;
        list.append(productItem);
      });

      pageInformation.textContent = `Page ${currentPage} of ${totalPages}`;

      previousButton.disabled = currentPage === 1;
      nextButton.disabled = currentPage === totalPages;
    };

    block.addEventListener('product-list-search', (event) => {
      currentQuery = event.detail?.query || '';
      currentPage = 1;
      renderPage();
    });

    previousButton.addEventListener('click', () => {
      if (currentPage > 1) {
        currentPage -= 1;
        renderPage();
        block.scrollIntoView({ behavior: 'smooth' });
      }
    });

    nextButton.addEventListener('click', () => {
      if (currentPage < totalPages) {
        currentPage += 1;
        renderPage();
        block.scrollIntoView({ behavior: 'smooth' });
      }
    });

    block.append(wishlistStatus, list, pagination);
    renderPage();
  } catch (error) {
    console.error('Unable to load product data:', error);

    status.textContent = 'Unable to load the products. Please try again later.';

    status.classList.add('product-list-error');
  }
}
