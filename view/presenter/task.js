// This file is part of Pa11y Dashboard.
//
// Pa11y Dashboard is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Pa11y Dashboard is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Pa11y Dashboard.  If not, see <http://www.gnu.org/licenses/>.
'use strict';

const presentIgnoreRules = require('./ignore');
const presentResult = require('./result');

const IBM_POLICIES = [
	'IBM_Accessibility',
	'IBM_Accessibility_next',
	'WCAG_2_2',
	'WCAG_2_1',
	'WCAG_2_0'
];

module.exports = presentTask;

function presentTask(task) {

	// Add additional info
	task.href = `/${task.id}`;
	task.hrefDelete = `/${task.id}/delete`;
	task.hrefRun = `/${task.id}/run`;
	task.hrefJson = `/${task.id}.json`;
	task.hrefEdit = `/${task.id}/edit`;
	task.hrefIgnore = `/${task.id}/ignore`;
	task.hrefUnignore = `/${task.id}/unignore`;
	task.hrefSuppress = `/${task.id}/suppress`;
	task.hrefUnsuppress = `/${task.id}/unsuppress`;

	// Enhance the ignored rules
	task.ignore = presentIgnoreRules(task.ignore);

	// Expose the runner list as a lookup so templates can tick the right boxes
	const runners = (Array.isArray(task.runners) && task.runners.length ?
		task.runners :
		['axe']);
	task.runners = runners;
	task.runnersInclude = {
		axe: runners.includes('axe'),
		ibm: runners.includes('ibm')
	};

	// Same again for the IBM ruleset dropdown
	task.ibmPolicy = task.ibmPolicy || 'IBM_Accessibility';
	task.ibmPolicySelected = {};
	for (const policy of IBM_POLICIES) {
		task.ibmPolicySelected[policy] = (task.ibmPolicy === policy);
	}

	// Suppressed issues, numbered so that the remove form can identify one
	// without needing a stable id on the record itself.
	task.suppressions = (task.suppressions || []).map((suppression, index) => ({
		index,
		runner: suppression.runner || '',
		code: suppression.code,
		selector: suppression.selector,
		note: suppression.note || '',
		date: suppression.date ? String(suppression.date).slice(0, 10) : '',
		hrefUnsuppress: `/${task.id}/unsuppress`
	}));
	task.suppressionCount = task.suppressions.length;

	// Change headers to a string format
	if (task.headers && typeof task.headers === 'object') {
		task.headers = Object.keys(task.headers).map(header => {
			return `${header}: ${task.headers[header]}`;
		}).join('\n');
	}

	// Present the last result if present. The task is passed through so that
	// its issues carry the suppression form values and bug report, exactly as
	// they do on an individual result page; without it the task page renders
	// issues with no actions on them.
	if (task.last_result) {
		task.lastResult = presentResult(task.last_result, task);
		delete task.last_result;
	}

	return task;
}
