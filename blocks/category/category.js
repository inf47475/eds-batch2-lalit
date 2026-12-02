import { createOptimizedPicture } from '../../scripts/aem.js';
import {
  DEFAULT_CATEGORY_DATA,
  DEFAULT_LIST_PAGE,
  DEFAULT_PRODUCT_DATA,
  PRODUCT_COUNT_LIMIT,
} from '../../scripts/constant.js';

const IMAGE_BREAKPOINTS = [
  { media: '(min-width: 900px)', width: '600' },
  { width: '400' },
];

function createCategoryPicture(src, alt) {
  const imageURL = new URL(src, window.location.origin);
  if (imageURL.origin === window.location.origin) {
    return createOptimizedPicture(imageURL.href, alt, false, IMAGE_BREAKPOINTS);
  }

  const picture = document.createElement('picture');
  const image = document.createElement('img');
  image.alt = alt;
  image.loading = 'lazy';
  image.src = imageURL.href;
  picture.append(image);
  return picture;
}

function getValue(product, name) {
  const key = Object.keys(product).find((k) => k.toLowerCase() === name);
  return key ? String(product[key]).trim() : '';
}

function getCategories(json, products) {
  const rows = Array.isArray(json.data) ? json.data : [];
  return rows.map((row) => {
    const name = getValue(row, 'name');
    const slug = getValue(row, 'slug');
    const category = slug || name;
    const categoryProducts = products.filter(
      (product) => getValue(product, 'category').toLowerCase() === category.toLowerCase()
        || getValue(product, 'category').toLowerCase() === name.toLowerCase(),
    );
    const categorySlug = slug || name.toLowerCase().replace(/\s+/g, '-');
    return {
      name,
      slug: categorySlug,
      link: getValue(row, 'path') || getValue(row, 'link') || `/category/${categorySlug}`,
      image: getValue(row, 'image'),
      fallbackImage: getValue(categoryProducts[0] || {}, 'image'),
      categoryId: getValue(row, 'category-id'),
      count: categoryProducts.length,
      sortOrder: Number(getValue(row, 'sort-order')) || Number.MAX_SAFE_INTEGER,
    };
  }).filter(({ name, slug }) => name && slug)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export default async function decorate(block) {
  const cells = [...block.querySelectorAll(':scope > div > div')];
  const productURL = new URL(DEFAULT_PRODUCT_DATA, window.location.origin);
  productURL.searchParams.set('offset', '0');
  productURL.searchParams.set('limit', PRODUCT_COUNT_LIMIT);
  const productPath = `${productURL.pathname}${productURL.search}`;
  const categoryPath = DEFAULT_CATEGORY_DATA;
  const listPage = cells
    .map((cell) => cell.textContent.trim())
    .find((text) => text.startsWith('/') && !text.endsWith('.json')) || DEFAULT_LIST_PAGE;

  block.textContent = '';

  const header = document.createElement('div');
  header.className = 'category-header';
  const heading = document.createElement('h2');
  heading.textContent = 'Browse by Categories';
  const viewAll = document.createElement('a');
  viewAll.href = listPage;
  viewAll.textContent = 'View All ';
  const decorativeArrow = document.createElement('span');
  decorativeArrow.setAttribute('aria-hidden', 'true');
  decorativeArrow.textContent = '→';
  viewAll.append(decorativeArrow);
  header.append(heading, viewAll);
  block.append(header);

  try {
    const [categoryResponse, productResponse] = await Promise.all([
      fetch(categoryPath),
      fetch(productPath),
    ]);
    if (!categoryResponse.ok) {
      throw new Error(`Category request failed with status ${categoryResponse.status}`);
    }
    if (!productResponse.ok) {
      throw new Error(`Product request failed with status ${productResponse.status}`);
    }
    const [categoryJson, productJson] = await Promise.all([
      categoryResponse.json(),
      productResponse.json(),
    ]);
    const products = Array.isArray(productJson.data) ? productJson.data : productJson.data?.data;
    const categories = getCategories(categoryJson, Array.isArray(products) ? products : []);

    const list = document.createElement('ul');
    list.className = 'category-list';

    categories.forEach(({
      name, link, image, fallbackImage, categoryId, count,
    }) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = link;
      a.dataset.categoryId = categoryId;

      const picture = document.createElement('div');
      picture.className = 'category-image';
      if (image || fallbackImage) {
        const fallbackURL = fallbackImage
          ? new URL(fallbackImage, window.location.origin).href
          : '';
        const imageURL = image
          ? new URL(image, window.location.origin).href
          : fallbackURL;
        const categoryPicture = createCategoryPicture(imageURL, name);
        const imageElement = categoryPicture.querySelector('img');
        if (imageElement && fallbackURL && imageURL !== fallbackURL) {
          imageElement.addEventListener('error', () => {
            categoryPicture.replaceWith(createCategoryPicture(fallbackURL, name));
          }, { once: true });
        }
        picture.append(categoryPicture);
      }

      const text = document.createElement('div');
      text.className = 'category-text';
      const categoryName = document.createElement('h3');
      categoryName.textContent = name;
      const productCount = document.createElement('p');
      productCount.textContent = `${count} ${count === 1 ? 'product' : 'products'}`;
      text.append(categoryName, productCount);

      const arrow = document.createElement('span');
      arrow.className = 'category-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '→';

      const footer = document.createElement('div');
      footer.className = 'category-footer';
      footer.append(text, arrow);

      a.append(picture, footer);
      li.append(a);
      list.append(li);
    });

    block.append(list);
  } catch (error) {
    console.error('Unable to load categories:', error);
    const errorMessage = document.createElement('p');
    errorMessage.className = 'category-error';
    errorMessage.setAttribute('role', 'alert');
    errorMessage.textContent = 'Unable to load categories. Please try again later.';
    block.append(errorMessage);
  }
}
