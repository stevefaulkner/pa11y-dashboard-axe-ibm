// This file is part of Pa11y Dashboard.
//
// Pa11y Dashboard is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
'use strict';

// GitHub rejects a prefilled issue URL that is too long with a 414, and other
// trackers have their own limits, so the body is trimmed well below that.
const MAX_BODY_LENGTH = 6000;

/**
 * Recognises the trackers we can prefill a new issue for.
 * @param {string} repositoryUrl The repository URL configured on the task.
 * @returns {object|null} The tracker kind and normalised base URL.
 */
function identifyTracker(repositoryUrl) {
	if (!repositoryUrl) {
		return null;
	}

	let parsed;
	try {
		parsed = new URL(repositoryUrl);
	} catch {
		return null;
	}
	if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
		return null;
	}

	// Trailing slashes and a trailing .git are both common in pasted URLs.
	const base = `${parsed.origin}${parsed.pathname}`
		.replace(/\/+$/, '')
		.replace(/\.git$/, '')
		.replace(/\/+$/, '');

	if (parsed.hostname === 'github.com' || parsed.hostname.endsWith('.github.com')) {
		return {kind: 'github',
			name: 'GitHub',
			base};
	}
	if (parsed.hostname === 'gitlab.com' || parsed.hostname.endsWith('.gitlab.com')) {
		return {kind: 'gitlab',
			name: 'GitLab',
			base};
	}
	return null;
}

/**
 * The issue title. Kept short and specific so that duplicates are easy to spot
 * in a tracker.
 * @param {object} issue The presented issue.
 * @param {object} task The task the issue belongs to.
 * @returns {string} A one-line title.
 */
function buildTitle(issue, task) {
	const runner = issue.runner ? `${issue.runner}: ` : '';
	return `a11y — ${runner}${issue.code} on ${task.name}`;
}

/**
 * The issue body, as Markdown. Includes what a developer needs to reproduce
 * and fix: where it is, what the engine said, and where the guidance lives.
 * @param {object} issue The presented issue.
 * @param {object} task The task the issue belongs to.
 * @param {object} [result] The result the issue came from, for dating.
 * @returns {string} A Markdown issue body.
 */
function buildBody(issue, task, result) {
	const lines = [];

	lines.push(`**Page:** ${task.url}`, '');
	lines.push(`**Rule:** \`${issue.code}\`${issue.runner ? ` (${issue.runner})` : ''}`);
	if (issue.impact) {
		lines.push(`**Impact:** ${issue.impact}`);
	}
	lines.push(`**Type:** ${issue.type}`);
	if (issue.needsFurtherReview) {
		lines.push('**Needs manual review:** the engine could not decide this automatically.');
	}
	lines.push('');

	if (issue.message) {
		lines.push(`> ${issue.message}`, '');
	}
	if (issue.description && issue.description !== issue.message) {
		lines.push(issue.description, '');
	}

	const items = issue.items || [];
	if (items.length) {
		lines.push(`**Affected elements (${items.length}):**`, '');
		// A long list helps nobody in a tracker; the dashboard has the rest.
		for (const item of items.slice(0, 20)) {
			lines.push(`- \`${item.selector}\``);
			if (item.context) {
				lines.push('', '  ```html', `  ${item.context}`, '  ```');
			}
		}
		if (items.length > 20) {
			lines.push(`- …and ${items.length - 20} more`);
		}
		lines.push('');
	}

	const solutions = issue.solutions || [];
	if (solutions.length) {
		lines.push('**Guidance:**', '');
		for (const solution of solutions) {
			lines.push(`- [${solution.title}](${solution.url})`);
		}
		lines.push('');
	}

	lines.push('---');
	const when = result && result.date ? ` on ${result.date}` : '';
	lines.push(`Reported by Pa11y Dashboard${when}.`);

	const body = lines.join('\n');
	return body.length > MAX_BODY_LENGTH ?
		`${body.slice(0, MAX_BODY_LENGTH)}\n\n…truncated.` :
		body;
}

/**
 * A prefilled "new issue" URL for the task's tracker, if it is one we know.
 * @param {string} repositoryUrl The repository URL configured on the task.
 * @param {string} title The issue title.
 * @param {string} body The issue body.
 * @returns {object|null} The tracker name and prefilled URL.
 */
function buildTrackerUrl(repositoryUrl, title, body) {
	const tracker = identifyTracker(repositoryUrl);
	if (!tracker) {
		return null;
	}

	if (tracker.kind === 'github') {
		const query = new URLSearchParams({title,
			body});
		return {name: tracker.name,
			url: `${tracker.base}/issues/new?${query}`};
	}

	// GitLab namespaces its new-issue parameters.
	const query = new URLSearchParams({
		'issue[title]': title,
		'issue[description]': body
	});
	return {name: tracker.name,
		url: `${tracker.base}/-/issues/new?${query}`};
}

/**
 * Everything the results view needs to offer a bug report for one issue.
 * @param {object} issue The presented issue.
 * @param {object} task The task the issue belongs to.
 * @param {object} [result] The result the issue came from.
 * @returns {object} Title, Markdown body and an optional tracker link.
 */
function buildIssueReport(issue, task, result) {
	const title = buildTitle(issue, task);
	const body = buildBody(issue, task, result);
	return {
		title,
		body,
		markdown: `# ${title}\n\n${body}`,
		tracker: buildTrackerUrl(task.repositoryUrl, title, body)
	};
}

module.exports = {
	buildIssueReport,
	buildTrackerUrl,
	identifyTracker,
	MAX_BODY_LENGTH
};
