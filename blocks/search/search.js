import {
  createOptimizedPicture,
  decorateIcons,
} from '../../scripts/aem.js';

const searchParams = new URLSearchParams(window.location.search);
const DEFAULT_INDEX = '/products.json?limit=1000';
const indexDataCache = new Map();

function findNextHeading(el) {
  let preceedingEl = el.parentElement.previousElement || el.parentElement.parentElement;
  let h = 'H2';
  while (preceedingEl) {
    const lastHeading = [...preceedingEl.querySelectorAll('h1, h2, h3, h4, h5, h6')].pop();
    if (lastHeading) {
      const level = parseInt(lastHeading.nodeName[1], 10);
      h = level < 6 ? `H${level + 1}` : 'H6';
      preceedingEl = false;
    } else {
      preceedingEl = preceedingEl.previousElement || preceedingEl.parentElement;
    }
  }
  return h;
}

function highlightTextElements(terms, elements) {
  elements.forEach((element) => {
    if (!element || !element.textContent) return;

    const matches = [];
    const { textContent } = element;
    terms.forEach((term) => {
      let start = 0;
      let offset = textContent.toLowerCase().indexOf(term.toLowerCase(), start);
      while (offset >= 0) {
        matches.push({ offset, term: textContent.substring(offset, offset + term.length) });
        start = offset + term.length;
        offset = textContent.toLowerCase().indexOf(term.toLowerCase(), start);
      }
    });

    if (!matches.length) {
      return;
    }

    matches.sort((a, b) => a.offset - b.offset);
    let currentIndex = 0;
    const fragment = matches.reduce((acc, { offset, term }) => {
      if (offset < currentIndex) return acc;
      const textBefore = textContent.substring(currentIndex, offset);
      if (textBefore) {
        acc.appendChild(document.createTextNode(textBefore));
      }
      const markedTerm = document.createElement('mark');
      markedTerm.textContent = term;
      acc.appendChild(markedTerm);
      currentIndex = offset + term.length;
      return acc;
    }, document.createDocumentFragment());
    const textAfter = textContent.substring(currentIndex);
    if (textAfter) {
      fragment.appendChild(document.createTextNode(textAfter));
    }
    element.innerHTML = '';
    element.appendChild(fragment);
  });
}

export async function fetchData(source) {
  let request = indexDataCache.get(source);
  if (!request) {
    request = fetch(source).then((response) => {
      if (!response.ok) {
        throw new Error(`Search index request failed with status ${response.status}`);
      }
      return response.json();
    }).then((json) => {
      if (!Array.isArray(json?.data)) {
        throw new Error('Search index response has an invalid data array.');
      }
      return json.data.filter((result) => {
        if (!result || typeof result.path !== 'string'
          || !result.path.startsWith('/')
          || ['/nav', '/footer'].includes(result.path)) return false;
        return !String(result.robots || '').toLowerCase().includes('noindex');
      });
    });
    indexDataCache.set(source, request);
  }

  try {
    return await request;
  } catch (error) {
    if (indexDataCache.get(source) === request) indexDataCache.delete(source);
    throw error;
  }
}

function renderResult(result, searchTerms, titleTag) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.href = result.path;
  if (result.image && !result.image.toLowerCase().includes('default-meta-image')) {
    const wrapper = document.createElement('div');
    wrapper.className = 'search-result-image';
    const pic = createOptimizedPicture(result.image, '', false, [{ width: '375' }]);
    wrapper.append(pic);
    a.append(wrapper);
  }
  if (result.title) {
    const title = document.createElement(titleTag);
    title.className = 'search-result-title';
    title.textContent = result.title;
    highlightTextElements(searchTerms, [title]);
    a.append(title);
  }
  if (result.description) {
    const description = document.createElement('p');
    description.textContent = result.description;
    highlightTextElements(searchTerms, [description]);
    a.append(description);
  }
  li.append(a);
  return li;
}

function clearSearchResults(block) {
  const searchResults = block.querySelector('.search-results');
  searchResults.innerHTML = '';
  searchResults.classList.remove('no-results');
  block.querySelector('.search-results-heading').hidden = true;
}

function clearSearch(block) {
  clearSearchResults(block);
  if (window.history.replaceState) {
    const url = new URL(window.location.href);
    url.searchParams.delete('q');
    window.history.replaceState({}, '', url.toString());
  }
}

async function renderResults(block, config, filteredData, searchTerms, showNoResults = true) {
  clearSearchResults(block);
  const searchResults = block.querySelector('.search-results');
  const heading = block.querySelector('.search-results-heading');
  const headingTag = searchResults.dataset.h;

  if (filteredData.length) {
    heading.hidden = false;
    searchResults.classList.remove('no-results');
    filteredData.forEach((result) => {
      const li = renderResult(result, searchTerms, headingTag);
      searchResults.append(li);
    });
  } else if (showNoResults) {
    heading.hidden = false;
    const noResultsMessage = document.createElement('li');
    searchResults.classList.add('no-results');
    noResultsMessage.textContent = config.placeholders.searchNoResults || 'No results found.';
    searchResults.append(noResultsMessage);
  }
}

function showSearchError(block) {
  clearSearchResults(block);
  block.querySelector('.search-results-heading').hidden = false;
  const searchResults = block.querySelector('.search-results');
  const errorMessage = document.createElement('li');
  errorMessage.textContent = 'Indexed pages are temporarily unavailable.';
  searchResults.append(errorMessage);
}

function compareFound(hit1, hit2) {
  return hit1.minIdx - hit2.minIdx;
}

function filterData(searchTerms, data) {
  const foundInHeader = [];
  const foundInMeta = [];

  data.forEach((result) => {
    let minIdx = -1;
    const heading = String(result.header || result.title || '').toLowerCase();

    searchTerms.forEach((term) => {
      const idx = heading.indexOf(term);
      if (idx < 0) return;
      if (minIdx < idx) minIdx = idx;
    });

    if (minIdx >= 0) {
      foundInHeader.push({ minIdx, result });
      return;
    }

    const metaContents = [
      result.title,
      result.description,
      result.category,
      result.path.split('/').pop(),
    ].map((value) => String(value || '')).join(' ').toLowerCase();
    searchTerms.forEach((term) => {
      const idx = metaContents.indexOf(term);
      if (idx < 0) return;
      if (minIdx < idx) minIdx = idx;
    });

    if (minIdx >= 0) {
      foundInMeta.push({ minIdx, result });
    }
  });

  return [
    ...foundInHeader.sort(compareFound),
    ...foundInMeta.sort(compareFound),
  ].map((item) => item.result);
}

async function handleSearch(e, block, config) {
  const searchValue = e.target.value;
  if (window.history.replaceState) {
    const url = new URL(window.location.href);
    if (searchValue.trim()) {
      url.searchParams.set('q', searchValue);
    } else {
      url.searchParams.delete('q');
    }
    window.history.replaceState({}, '', url.toString());
  }

  const productList = document.querySelector('.product-list');
  if (productList) {
    productList.dispatchEvent(new CustomEvent('product-list-search', {
      detail: { query: searchValue },
    }));
  }

  if (searchValue.trim().length < 3) {
    if (productList) clearSearchResults(block);
    else clearSearch(block);
    return;
  }
  const searchTerms = searchValue.trim().toLowerCase().split(/\s+/).filter(Boolean);

  try {
    const data = await fetchData(config.source);
    if (block.querySelector('.search-input').value !== searchValue) return;
    const filteredData = filterData(searchTerms, data).filter(
      (result) => !productList || result.path !== window.location.pathname,
    );
    await renderResults(block, config, filteredData, searchTerms, !productList);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to search the page index:', error);
    if (block.querySelector('.search-input').value === searchValue) {
      showSearchError(block);
    }
  }
}

function searchResultsContainer(block) {
  const container = document.createElement('div');
  const headingTag = findNextHeading(block);
  const heading = document.createElement(headingTag.toLowerCase());
  heading.className = 'search-results-heading';
  heading.textContent = 'Matching pages';
  heading.hidden = true;

  const results = document.createElement('ul');
  results.className = 'search-results';
  const resultHeadingLevel = Math.min(Number(headingTag.slice(1)) + 1, 6);
  results.dataset.h = `H${resultHeadingLevel}`;

  results.setAttribute('role', 'status');
  results.setAttribute('aria-live', 'polite');
  results.setAttribute('aria-atomic', true);
  results.setAttribute('aria-label', 'Matching pages');

  container.append(heading, results);
  return container;
}

function searchInput(block, config) {
  const input = document.createElement('input');
  input.setAttribute('type', 'search');
  input.className = 'search-input';

  const searchPlaceholder = config.placeholders.searchPlaceholder || 'Search...';
  input.placeholder = searchPlaceholder;
  input.setAttribute('aria-label', searchPlaceholder);

  input.addEventListener('input', (e) => {
    handleSearch(e, block, config);
  });

  input.addEventListener('keyup', (e) => { if (e.code === 'Escape') { clearSearch(block); } });

  return input;
}

function searchIcon() {
  const icon = document.createElement('span');
  icon.classList.add('icon', 'icon-search');
  return icon;
}

function searchBox(block, config) {
  const box = document.createElement('div');
  box.classList.add('search-box');
  box.append(
    searchIcon(),
    searchInput(block, config),
  );

  return box;
}

export default function decorate(block) {
  block.innerHTML = '';
  block.append(
    searchBox(block, { source: DEFAULT_INDEX, placeholders: {} }),
    searchResultsContainer(block),
  );

  if (searchParams.get('q')) {
    const input = block.querySelector('input');
    input.value = searchParams.get('q');
    input.dispatchEvent(new Event('input'));
  }

  decorateIcons(block);
}
