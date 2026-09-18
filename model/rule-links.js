// This file is part of Pa11y Dashboard.
//
// Pa11y Dashboard is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
'use strict';

const fs = require('fs');
const path = require('path');

// Overrides live in a JSON file rather than in Mongo, so that the dashboard
// needs no new webservice endpoints. The path is configurable because the
// default sits inside the application directory, which is read-only in some
// container setups.
const defaultPath = path.join(__dirname, '..', 'data', 'rule-links.json');
const storePath = process.env.RULE_LINKS_PATH || defaultPath;

// Keys are "<runner>:<code>", values are replacement URLs.
let overrides = null;

/**
 * Only http(s) URLs are accepted. Anything else is rejected rather than
 * stored, so that a saved override can never introduce a javascript: or
 * data: link into a results page.
 * @param {string} url The candidate URL.
 * @returns {boolean} Whether the URL is safe to store and render.
 */
function isValidUrl(url) {
	try {
		const parsed = new URL(url);
		return parsed.protocol === 'http:' || parsed.protocol === 'https:';
	} catch {
		return false;
	}
}

/**
 * Reads the override file into memory. A missing or unreadable file is not an
 * error: it simply means nothing has been customised yet.
 * @returns {object} The override map.
 */
function load() {
	if (overrides) {
		return overrides;
	}
	overrides = {};
	try {
		const parsed = JSON.parse(fs.readFileSync(storePath, 'utf-8'));
		for (const [key, url] of Object.entries(parsed)) {
			if (typeof url === 'string' && isValidUrl(url)) {
				overrides[key] = url;
			}
		}
	} catch {
		// No file yet, or it is unreadable or malformed. Start empty.
	}
	return overrides;
}

/**
 * @param {string} runner The runner that produced the issue.
 * @param {string} code The rule code.
 * @returns {string|null} The override URL, or null when none is set.
 */
function getOverride(runner, code) {
	return load()[`${runner}:${code}`] || null;
}

/**
 * Replaces the whole override map. Entries whose URL is blank are dropped,
 * which is how the form clears an override.
 * @param {object} submitted Map of "<runner>:<code>" to URL.
 * @returns {object} The stored overrides.
 * @throws {Error} If the file cannot be written.
 */
function save(submitted) {
	const next = {};
	for (const [key, url] of Object.entries(submitted || {})) {
		const trimmed = typeof url === 'string' ? url.trim() : '';
		if (trimmed && isValidUrl(trimmed)) {
			next[key] = trimmed;
		}
	}
	fs.mkdirSync(path.dirname(storePath), {recursive: true});
	fs.writeFileSync(storePath, `${JSON.stringify(next, null, '\t')}\n`, 'utf-8');
	overrides = next;
	return overrides;
}

module.exports = {
	getOverride,
	isValidUrl,
	load,
	save,
	storePath
};
