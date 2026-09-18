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

let cache = null;

/**
 * Every rule axe-core knows about, with the help URL it would link to.
 * @returns {Array<object>} Catalogue entries for the axe runner.
 */
function getAxeRules() {
	let axe;
	try {
		axe = require('axe-core');
	} catch {
		// axe-core is a dependency, but a missing install should degrade to an
		// empty section rather than taking the whole page down.
		return [];
	}
	return axe.getRules().map(rule => ({
		runner: 'axe',
		code: rule.ruleId,
		description: rule.description || rule.help || '',
		defaultUrl: rule.helpUrl || ''
	}));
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
				seen.set(ruleId, {
					runner: 'ibm',
					code: ruleId,
					description: ruleMessage || '',
					wcag: wcag || '',
					defaultUrl: `${IBM_HELP_BASE + ruleId}.html`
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
