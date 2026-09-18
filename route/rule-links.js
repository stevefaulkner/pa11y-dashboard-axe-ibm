// This file is part of Pa11y Dashboard.
//
// Pa11y Dashboard is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
'use strict';

const getRuleCatalogue = require('../data/rule-catalogue');
const ruleLinks = require('../model/rule-links');

/**
 * Builds the view model: every known rule, with its default link and any
 * override currently in force.
 * @param {object} overrides The stored override map.
 * @returns {object} Rules grouped by runner, plus counts for the summary.
 */
function presentCatalogue(overrides) {
	const rules = getRuleCatalogue().map(rule => {
		const override = overrides[`${rule.runner}:${rule.code}`] || '';
		return {
			key: `${rule.runner}:${rule.code}`,
			runner: rule.runner,
			code: rule.code,
			description: rule.description,
			references: rule.references || [],
			wcag: rule.wcag || '',
			defaultUrl: rule.defaultUrl,
			override,
			isOverridden: Boolean(override),
			effectiveUrl: override || rule.defaultUrl
		};
	});

	return {
		axeRules: rules.filter(rule => rule.runner === 'axe'),
		ibmRules: rules.filter(rule => rule.runner === 'ibm'),
		totalCount: rules.length,
		overriddenCount: rules.filter(rule => rule.isOverridden).length
	};
}

module.exports = function route(app) {

	app.express.get('/rule-links', (request, response) => {
		response.render('rule-links', {
			...presentCatalogue(ruleLinks.load()),
			storePath: ruleLinks.storePath,
			saved: request.query.saved === 'true',
			isRuleLinksPage: true
		});
	});

	app.express.post('/rule-links', (request, response) => {
		// The form posts one field per rule, named links[<runner>:<code>].
		// Blank fields mean "use the default" and are discarded by the model.
		const submitted = request.body.links || {};

		// Anything the model would reject is reported back rather than silently
		// dropped, so that a typo does not look like a successful save.
		const invalid = Object.entries(submitted)
			.filter(([, url]) => typeof url === 'string' && url.trim())
			.filter(([, url]) => !ruleLinks.isValidUrl(url.trim()))
			.map(([key]) => key);

		if (invalid.length) {
			return response.render('rule-links', {
				...presentCatalogue(ruleLinks.load()),
				storePath: ruleLinks.storePath,
				error: `These rules have an invalid URL (http:// or https:// required): ${invalid.join(', ')}`,
				isRuleLinksPage: true
			});
		}

		try {
			ruleLinks.save(submitted);
		} catch (error) {
			return response.render('rule-links', {
				...presentCatalogue(ruleLinks.load()),
				storePath: ruleLinks.storePath,
				error: `Could not save to ${ruleLinks.storePath}: ${error.message}`,
				isRuleLinksPage: true
			});
		}

		return response.redirect('/rule-links?saved=true');
	});

};
