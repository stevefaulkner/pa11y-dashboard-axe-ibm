'use strict';

module.exports = function suppress(app) {

	// Marks one issue instance as not applicable or a false positive. The
	// suppression is stored on the task, so it takes effect from the next run.
	app.express.post('/:id/suppress', (request, response, next) => {
		app.webservice.task(request.params.id).get({}, (error, task) => {
			if (error) {
				return next();
			}

			const {code, selector} = request.body;
			if (typeof code !== 'string' || typeof selector !== 'string' || !code) {
				return response.redirect(`/${request.params.id}`);
			}

			const suppressions = task.suppressions || [];
			const alreadyPresent = suppressions.some(suppression =>
				suppression.code === code &&
				suppression.selector === selector &&
				suppression.runner === (request.body.runner || ''));

			if (!alreadyPresent) {
				suppressions.push({
					runner: request.body.runner || '',
					code,
					selector,
					note: request.body.note || '',
					date: new Date().toISOString()
				});
			}

			return app.webservice.task(request.params.id).edit({
				name: task.name,
				suppressions
			}, () => response.redirect(`/${request.params.id}?issue-suppressed`));
		});
	});

	// Restores a previously suppressed issue.
	app.express.post('/:id/unsuppress', (request, response, next) => {
		app.webservice.task(request.params.id).get({}, (error, task) => {
			if (error) {
				return next();
			}

			const index = Number.parseInt(request.body.index, 10);
			const suppressions = task.suppressions || [];
			if (Number.isInteger(index) && index >= 0 && index < suppressions.length) {
				suppressions.splice(index, 1);
			}

			return app.webservice.task(request.params.id).edit({
				name: task.name,
				suppressions
			}, () => response.redirect(`/${request.params.id}?issue-unsuppressed`));
		});
	});

};
