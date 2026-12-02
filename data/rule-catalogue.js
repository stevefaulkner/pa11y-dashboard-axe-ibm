// This file is part of Pa11y Dashboard.
//
// Pa11y Dashboard is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
'use strict';

const fs = require('fs');
const path = require('path');

const IBM_HELP_BASE = 'https://able.ibm.com/rules/archives/latest/doc/en-US/';

// Published Understanding documents have no file extension.
const UNDERSTANDING_BASE = 'https://www.w3.org/WAI/WCAG22/Understanding/';
const TECHNIQUES_BASE = 'https://www.w3.org/WAI/WCAG22/Techniques/';

// Success criterion number to slug, title and level. Generated from the
// guidelines source in w3c/wcag, so the slugs match the published documents.
const successCriteria = require('./wcag-sc.json');

let cache = null;

/**
 * Turns a list of success criterion numbers into W3C reference links.
 * Unknown numbers are skipped rather than linked, so a criterion this build
 * does not know about cannot produce a broken URL.
 * @param {Array<string>} numbers Success criterion numbers such as '1.4.3'.
 * @returns {Array<object>} Reference descriptors.
 */
function toReferences(numbers) {
	return numbers
		.filter(number => successCriteria[number])
		.map(number => {
			const criterion = successCriteria[number];
			return {
				number,
				slug: criterion.slug,
				title: criterion.title,
				level: criterion.level,
				understandingUrl: UNDERSTANDING_BASE + criterion.slug,
				// Each Understanding page carries a Techniques section listing the
				// sufficient techniques, advisory techniques and failures for that
				// criterion. The anchor is published as part of the page.
				techniquesUrl: `${UNDERSTANDING_BASE + criterion.slug}#techniques`
			};
		});
}

/**
 * Axe tags encode success criteria as 'wcag' followed by digits, where the
 * first digit is the principle, the second the guideline and the remainder
 * the criterion: wcag111 is 1.1.1 and wcag1410 is 1.4.10. Level tags such as
 * 'wcag2a' and category tags such as 'cat.forms' do not match.
 * @param {Array<string>} tags An axe rule's tags.
 * @returns {Array<string>} Success criterion numbers.
 */
function scNumbersFromAxeTags(tags) {
	return (tags || [])
		.map(tag => /^wcag(\d{3,4})$/.exec(tag))
		.filter(Boolean)
		.map(([, digits]) => `${digits[0]}.${digits[1]}.${digits.slice(2)}`);
}

/**
 * The engine's rules.csv lists criteria in a single field, separated by
 * commas or semicolons, and sometimes with a trailing note.
 * @param {string} field The 'WCAG Requirements' field.
 * @returns {Array<string>} Success criterion numbers.
 */
function scNumbersFromIbmField(field) {
	return (field || '')
		.split(/[,;]/)
		.map(part => (/(\d+\.\d+\.\d+)/.exec(part) || [])[1])
		.filter(Boolean);
}

/**
 * Every rule axe-core knows about, with the help URL it would link to.
 * @returns {Array<object>} Catalogue entries for the axe runner.
 */
function getAxeRules() {
	let axe;
	try {
		axe = require('axe-core');
	} catch {
		// Axe-core is a dependency, but a missing install should degrade to an
		// empty section rather than taking the whole page down.
		return [];
	}
	return axe.getRules().map(rule => {
		const references = toReferences(scNumbersFromAxeTags(rule.tags));
		return {
			runner: 'axe',
			code: rule.ruleId,
			description: rule.description || rule.help || '',
			references,
			engineUrl: rule.helpUrl || '',
			// Rules with no mapped criterion (axe's best-practice rules) keep the
			// engine's own documentation, since there is no W3C page to point at.
			defaultUrl: references.length ? references[0].understandingUrl : (rule.helpUrl || '')
		};
	});
}

/**
 * Parses one line of the engine's rules.csv. The file is quoted CSV and the
 * rule messages contain commas, so a naive split is not safe.
 * @param {string} line A single CSV line.
 * @returns {Array<string>} The line's fields.
 */
function parseCsvLine(line) {
	const fields = [];
	let current = '';
	let inQuotes = false;
	for (let index = 0; index < line.length; index += 1) {
		const character = line[index];
		if (character === '"') {
			if (inQuotes && line[index + 1] === '"') {
				current += '"';
				index += 1;
			} else {
				inQuotes = !inQuotes;
			}
		} else if (character === ',' && !inQuotes) {
			fields.push(current.trim());
			current = '';
		} else {
			current += character;
		}
	}
	fields.push(current.trim());
	return fields;
}

/**
 * Every rule the IBM Equal Access engine knows about. The engine ships a
 * rules.csv listing one row per rule and reason, so rows are collapsed to one
 * entry per rule id. Help pages are published one per rule id.
 * @returns {Array<object>} Catalogue entries for the ibm runner.
 */
function getIbmRules() {
	let csvPath;
	try {
		const enginePath = require.resolve('accessibility-checker-engine/package.json');
		csvPath = path.join(path.dirname(enginePath), 'help', 'rules.csv');
	} catch {
		return [];
	}

	let contents;
	try {
		contents = fs.readFileSync(csvPath, 'utf-8');
	} catch {
		return [];
	}

	const seen = new Map();
	contents
		.split(/\r?\n/)
		.slice(1)
		.filter(line => line.trim())
		.map(parseCsvLine)
		.forEach(([ruleId, , ruleMessage, , , , wcag]) => {
			if (ruleId && !seen.has(ruleId)) {
				const references = toReferences(scNumbersFromIbmField(wcag));
				const engineUrl = `${IBM_HELP_BASE + ruleId}.html`;
				seen.set(ruleId, {
					runner: 'ibm',
					code: ruleId,
					description: ruleMessage || '',
					wcag: wcag || '',
					references,
					engineUrl,
					defaultUrl: references.length ? references[0].understandingUrl : engineUrl
				});
			}
		});
	return [...seen.values()];
}

/**
 * The full rule catalogue, sorted by rule code within each runner. Built once
 * and cached, because it only changes when the engine packages change.
 * @returns {Array<object>} All known rules from both runners.
 */
function getRuleCatalogue() {
	if (!cache) {
		const byCode = (first, second) => first.code.localeCompare(second.code);
		cache = [
			...getAxeRules().sort(byCode),
			...getIbmRules().sort(byCode)
		];
	}
	return cache;
}

module.exports = getRuleCatalogue;
module.exports.IBM_HELP_BASE = IBM_HELP_BASE;
module.exports.UNDERSTANDING_BASE = UNDERSTANDING_BASE;
module.exports.TECHNIQUES_BASE = TECHNIQUES_BASE;
module.exports.toReferences = toReferences;
module.exports.scNumbersFromAxeTags = scNumbersFromAxeTags;
module.exports.scNumbersFromIbmField = scNumbersFromIbmField;

// Lookup index, built lazily alongside the catalogue.
let index = null;

/**
 * @param {string} runner The runner that produced an issue.
 * @param {string} code The rule code.
 * @returns {object|null} The catalogue entry, or null if unknown.
 */
function findRule(runner, code) {
	if (!index) {
		index = new Map(getRuleCatalogue().map(rule => [`${rule.runner}:${rule.code}`, rule]));
	}
	return index.get(`${runner}:${code}`) || null;
}

/**
 * The reference links shown for an issue: the W3C Understanding document for
 * each mapped success criterion. Only when a rule maps to no criterion does
 * the engine's own documentation stand in, so that such issues still carry
 * guidance.
 * @param {string} runner The runner that produced the issue.
 * @param {string} code The rule code.
 * @returns {Array<object>} Solution links for the results view.
 */
function getDefaultSolutions(runner, code) {
	const rule = findRule(runner, code);
	const solutions = [];
	for (const reference of (rule ? rule.references : [])) {
		const level = reference.level ? ` (Level ${reference.level})` : '';
		solutions.push({
			title: `Understanding ${reference.number} ${reference.title}${level}`,
			url: reference.understandingUrl
		});
		solutions.push({
			title: `Techniques for ${reference.number} ${reference.title}`,
			url: reference.techniquesUrl
		});
	}

	if (solutions.length) {
		return solutions;
	}

	// Rules that map to no success criterion — axe's best-practice rules and
	// IBM rules whose requirement is 'ARIA' or 'HTML' rather than a criterion —
	// have no technique to point at, because techniques are defined per
	// criterion. They get the Techniques index rather than a vendor page.
	return [{
		title: 'Browse WCAG 2.2 Techniques',
		url: TECHNIQUES_BASE
	}];
}

module.exports.findRule = findRule;
module.exports.getDefaultSolutions = getDefaultSolutions;
