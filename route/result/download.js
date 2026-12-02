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

const moment = require('moment');

const {getDefaultSolutions} = require('../../data/rule-catalogue');
const ruleLinks = require('../../model/rule-links');

// Pa11y's axe runner builds its message as "<help> (<helpUrl>)", so the vendor
// URL is inside the message text itself rather than only in runnerExtras.
const TRAILING_URL = /\s*\(https?:\/\/[^\s)]+\)\s*$/;

/**
 * The message without the vendor URL the engine appended to it.
 * @param {object} issue A stored issue.
 * @returns {string} The cleaned message.
 */
function cleanMessage(issue) {
	const extras = issue.runnerExtras || {};
	const message = extras.help || issue.message || '';
	return message.replace(TRAILING_URL, '').trim();
}

/**
 * The guidance URLs shown for an issue, honouring any override set on the
 * Guidance links page. Exports carry the same links as the interface.
 * @param {object} issue A stored issue.
 * @returns {string} Space-separated URLs.
 */
function guidanceUrls(issue) {
	const runner = issue.runner || 'htmlcs';
	const override = ruleLinks.getOverride(runner, issue.code);
	if (override) {
		return override;
	}
	return getDefaultSolutions(runner, issue.code)
		.map(solution => solution.url)
		.join(' ');
}

module.exports = function download(app) {
	function getTaskAndResult(request, response, next) {
		app.webservice.task(request.params.id).get({}, (error, task) => {
			if (error) {
				return next('route');
			}
			app.webservice
				.task(request.params.id)
				.result(request.params.rid)
				.get({full: true}, (webserviceError, result) => {
					if (webserviceError) {
						return next('route');
					}
					response.locals.task = task;
					response.locals.result = result;
					next();
				});
		});
	}

	function getDownloadFileName(task, result, extension) {
		return [
			'pa11y',
			'--',
			task.url
				.replace(/^https?:\/\//i, '')
				.replace(/\/$/, '')
				.replace(/[^a-z0-9.\-_]+/gi, '-'),
			'--',
			task.standard.toLowerCase(),
			'--',
			moment(result.date).format('YYYY-MM-DD'),
			'.',
			extension
		].join('');
	}

	app.express.get('/:id/:rid.csv', getTaskAndResult, (request, response) => {
		const {task} = response.locals;
		const {result} = response.locals;
		const rows = ['"code","runner","message","type","impact","context","selector","guidance"'];
		result.results.forEach(msg => {
			const extras = msg.runnerExtras || {};
			rows.push([
				JSON.stringify(msg.code),
				JSON.stringify(msg.runner || ''),
				JSON.stringify(cleanMessage(msg)),
				JSON.stringify(msg.type),
				JSON.stringify(extras.impact || extras.level || ''),
				JSON.stringify(msg.context),
				JSON.stringify(msg.selector),
				JSON.stringify(guidanceUrls(msg))
			].join(','));
		});
		response.attachment(getDownloadFileName(task, result, 'csv'));
		response.send(rows.join('\n'));
	});

	app.express.get('/:id/:rid.json', getTaskAndResult, (request, response) => {
		const {task} = response.locals;
		const {result} = response.locals;
		response.attachment(getDownloadFileName(task, result, 'json'));
		delete task.id;
		delete result.id;
		result.task = task;

		// Replace the engine's own help links with the guidance the dashboard
		// shows, so an export carries no vendor documentation either.
		result.results = (result.results || []).map(issue => {
			const extras = {...issue.runnerExtras};
			delete extras.helpUrl;
			delete extras.help;
			return {
				...issue,
				message: cleanMessage(issue),
				runnerExtras: extras,
				guidance: getDefaultSolutions(issue.runner || 'htmlcs', issue.code)
			};
		});

		response.send(result);
	});
};
