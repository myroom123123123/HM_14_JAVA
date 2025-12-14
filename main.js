
// DataManager class must be defined before usage
class DataManager {
	constructor(apiUrl, maxRetries = 3) {
		this.apiUrl = apiUrl;
		this.maxRetries = maxRetries;
		this.cache = new Map();
	}

	async fetchData(endpoint = '', options = {}, retries = this.maxRetries, page = null, limit = null, abortController = null) {
		let url = `${this.apiUrl}${endpoint}`;
		const params = [];
		if (page !== null && limit !== null) {
			params.push(`_page=${page}`);
			params.push(`_limit=${limit}`);
		}
		if (params.length > 0) {
			url += (url.includes('?') ? '&' : '?') + params.join('&');
		}
		if (this.cache.has(url)) {
			return this.cache.get(url);
		}
		try {
			const fetchOptions = { ...options };
			if (abortController) {
				fetchOptions.signal = abortController.signal;
			}
			const response = await fetch(url, fetchOptions);
			if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
			const data = await response.json();
			this.cache.set(url, data);
			return data;
		} catch (error) {
			if (abortController && abortController.signal.aborted) {
				throw new Error('Request was aborted');
			}
			if (retries > 0) {
				return this.fetchData(endpoint, options, retries - 1, page, limit, abortController);
			} else {
				throw error;
			}
		}
	}

	async filterData(data, filterFn) {
		return data.filter(filterFn);
	}

	async sortData(data, compareFn) {
		return [...data].sort(compareFn);
	}
}

// Debounce utility for search/filter
function debounce(fn, delay) {
	let timeoutId;
	return function (...args) {
		if (timeoutId) clearTimeout(timeoutId);
		timeoutId = setTimeout(() => fn.apply(this, args), delay);
	};
}

// --- UI Integration ---
const manager = new DataManager('https://jsonplaceholder.typicode.com/');
const postsDiv = document.getElementById('posts');
const searchInput = document.getElementById('searchInput');
const sortSelect = document.getElementById('sortSelect');
const prevPageBtn = document.getElementById('prevPage');
const nextPageBtn = document.getElementById('nextPage');
const pageInfo = document.getElementById('pageInfo');
const cancelBtn = document.getElementById('cancelBtn');
const errorMsg = document.getElementById('errorMsg');

let currentPage = 1;
const pageSize = 10;
let lastQuery = '';
let lastSort = 'default';
let allPosts = [];
let filteredPosts = [];
let loading = false;
let currentAbortController = null;

function renderPosts(posts) {
	if (!posts.length) {
		postsDiv.innerHTML = '<p>No posts found.</p>';
		return;
	}
	postsDiv.innerHTML = posts.map(post => `
		<div class="post">
			<h3>${post.title}</h3>
			<p>${post.body}</p>
			<small>ID: ${post.id}</small>
		</div>
	`).join('');
}

function updatePageInfo() {
	const totalPages = Math.ceil(filteredPosts.length / pageSize) || 1;
	pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
	prevPageBtn.disabled = currentPage === 1;
	nextPageBtn.disabled = currentPage === totalPages;
}

function showError(msg) {
	errorMsg.textContent = msg;
}

function clearError() {
	errorMsg.textContent = '';
}

async function fetchAllPosts() {
	clearError();
	if (loading) return;
	loading = true;
	if (currentAbortController) currentAbortController.abort();
	currentAbortController = new AbortController();
	try {
		allPosts = await manager.fetchData('posts', {}, manager.maxRetries, null, null, currentAbortController);
		loading = false;
		filterSortAndRender();
	} catch (err) {
		loading = false;
		if (err.message === 'Request was aborted') {
			showError('Request cancelled.');
		} else {
			showError('Error loading posts: ' + err.message);
		}
		renderPosts([]);
	}
}

function filterSortAndRender() {
	// Filter
	if (lastQuery) {
		filteredPosts = allPosts.filter(post => post.title.toLowerCase().includes(lastQuery.toLowerCase()));
	} else {
		filteredPosts = [...allPosts];
	}
	// Sort
	if (lastSort === 'title') {
		filteredPosts.sort((a, b) => a.title.localeCompare(b.title));
	} else if (lastSort === 'titleDesc') {
		filteredPosts.sort((a, b) => b.title.localeCompare(a.title));
	} else if (lastSort === 'id') {
		filteredPosts.sort((a, b) => a.id - b.id);
	} else if (lastSort === 'idDesc') {
		filteredPosts.sort((a, b) => b.id - a.id);
	}
	// Pagination
	const totalPages = Math.ceil(filteredPosts.length / pageSize) || 1;
	if (currentPage > totalPages) currentPage = totalPages;
	const start = (currentPage - 1) * pageSize;
	const end = start + pageSize;
	renderPosts(filteredPosts.slice(start, end));
	updatePageInfo();
}

const debouncedFilterSort = debounce(() => {
	currentPage = 1;
	filterSortAndRender();
}, 400);

searchInput.addEventListener('input', e => {
	lastQuery = e.target.value;
	debouncedFilterSort();
});

sortSelect.addEventListener('change', e => {
	lastSort = e.target.value;
	filterSortAndRender();
});

prevPageBtn.addEventListener('click', () => {
	if (currentPage > 1) {
		currentPage--;
		filterSortAndRender();
	}
});

nextPageBtn.addEventListener('click', () => {
	const totalPages = Math.ceil(filteredPosts.length / pageSize) || 1;
	if (currentPage < totalPages) {
		currentPage++;
		filterSortAndRender();
	}
});

cancelBtn.addEventListener('click', () => {
	if (currentAbortController) {
		currentAbortController.abort();
	}
});

// Initial load
fetchAllPosts();
