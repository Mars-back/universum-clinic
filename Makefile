.PHONY: check test unit integration e2e mutation coverage deps load profile plan

node_modules/.package-lock.json: package.json package-lock.json
	npm ci

deps: node_modules/.package-lock.json

check: deps
	npm run check

test: deps
	npm test

unit: deps
	npm run test:unit

integration: deps
	npm run test:integration

e2e: deps
	npm run test:e2e

mutation: deps
	npm run mutation

coverage: deps
	npm run test:coverage

load: deps
	npm run load

profile: deps
	npm run profile

plan: deps
	npm run plan