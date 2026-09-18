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

const ruleLinks = require('../../model/rule-links');
const {getDefaultSolutions} = require('../../data/rule-catalogue');
const {buildIssueReport} = require('../../data/bug-report');

const groupBy = require('lodash.groupby');
const keys = require('lodash.keys');
const presentIgnoreRules = require('./ignore');
const techs = require('../../data/techniques')();

module.exports = presentResult;

function presentResult(result, task) {

	// Add additional info
	result.href = `/${result.task}/${result.id}`;
	result.hrefCsv = `/${result.task}/${result.id}.csv`;
	result.hrefJson = `/${result.task}/${result.id}.json`;

	// Parse date
	result.date = new Date(result.date);

	// Enhance the ignored rules
	result.ignore = presentIgnoreRules(result.ignore);

	// Split out message types
	if (result.results) {
		const groupedByType = groupBy(result.results, 'type');
		['error', 'warning', 'notice'].forEach(type => {
			const pluralType = `${type}s`;
			const results = groupedByType[type] || [];
			const groupedByCode = groupBy(results, 'code');
			result[pluralType] = keys(groupedByCode).map(group => {
				const groupMessage = groupedByCode[group][0];
				groupMessage.count = groupedByCode[group].length;
				groupMessage.items = groupedByCode[group].map(plural => ({
					selector: plural.selector,
					context: plural.context
				}));
				groupMessage.runner = groupMessage.runner || 'htmlcs';

				// A customised guidance link replaces the engine's own, for both
				// runners. Applied here so every results view picks it up.
				// An override replaces the whole default list with a single link,
				// rather than rewriting each entry, which would otherwise produce
				// several identical links for a rule with more than one default.
				const applyOverride = solutions => {
					const override = ruleLinks.getOverride(groupMessage.runner, groupMessage.code);
					if (!override) {
						return solutions;
					}
					return [{
						title: `Guidance for "${groupMessage.code}"`,
						url: override
					}];
				};

				if (groupMessage.runner === 'ibm') {
					// The IBM engine reports a rule id, a severity pair and a link
					// into its own rule documentation.
					const ibmExtras = groupMessage.runnerExtras || {};
					groupMessage.impact = ibmExtras.level || null;
					groupMessage.description = ibmExtras.description || null;
					groupMessage.needsFurtherReview = Boolean(ibmExtras.needsFurtherReview);
					groupMessage.solutions = applyOverride(getDefaultSolutions(
						'ibm',
						groupMessage.code,
						ibmExtras.helpUrl
					));
					groupMessage.bugReport = task ?
						buildIssueReport(groupMessage, task, result) :
						null;
					attachSuppressionFields(groupMessage, task);
					return groupMessage;
				}

				if (groupMessage.runner === 'axe') {
					// Axe reports a flat rule id, a plain-English description and
					// a link to the Deque University page for the rule.
					const extras = groupMessage.runnerExtras || {};
					groupMessage.impact = extras.impact || null;
					groupMessage.description = extras.description || null;
					groupMessage.needsFurtherReview = Boolean(extras.needsFurtherReview);
					// Axe's message repeats the help URL inline; we render it as a
					// proper link below, so prefer the bare help text.
					groupMessage.message = extras.help || groupMessage.message;
					groupMessage.solutions = applyOverride(getDefaultSolutions(
						'axe',
						groupMessage.code,
						extras.helpUrl
					));
					groupMessage.bugReport = task ?
						buildIssueReport(groupMessage, task, result) :
						null;
					attachSuppressionFields(groupMessage, task);
					return groupMessage;
				}

				// Map standard to techniques
				const data = groupMessage.code.split('.');
				data.splice(0, 4);
				const techniques = data.join('.').split(',').map(code => code.split('.')[0]);
				groupMessage.solutions = techniques.reduce((prev, technique) => {
					if (techs[technique] && techs[technique].title) {
						prev.push({
							title: techs[technique].title || null,
							url: techs[technique].url || null
						});
					}
					return prev;
				}, []);
				groupMessage.solutions = applyOverride(groupMessage.solutions);
				groupMessage.bugReport = task ?
					buildIssueReport(groupMessage, task, result) :
					null;
				attachSuppressionFields(groupMessage, task);
				return groupMessage;
			})
				.sort((currentItem, nextItem) => {
					return nextItem.count - currentItem.count;
				});
		});
	}

	return result;
}


/**
 * Copies the values the suppression form needs onto each affected element.
 * The template would otherwise have to walk back up several block scopes to
 * reach them, which is brittle: Handlebars counts every block helper, so the
 * required number of `../` steps changes whenever the markup is restructured.
 * @param {object} groupMessage An issue grouped by rule.
 * @param {object} [task] The task being viewed.
 * @returns {void}
 */
function attachSuppressionFields(groupMessage, task) {
	if (!task || !task.id) {
		return;
	}
	for (const item of groupMessage.items || []) {
		item.hrefSuppress = `/${task.id}/suppress`;
		item.suppressCode = groupMessage.code;
		item.suppressRunner = groupMessage.runner || '';
	}
}
