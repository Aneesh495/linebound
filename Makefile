.PHONY: bootstrap doctor build test serve exact prove stress arena analyze tree-proof verify-proof demo bench acceptance verify negative browser docs release

NODE ?= node
EVIDENCE ?= evidence/full
BROWSER_OUT ?= build/browser
RELEASE_OUT ?= build/release

bootstrap: doctor

doctor:
	$(NODE) -e 'if (+process.versions.node.split(".")[0] < 22) process.exit(1); console.log(process.version)'
	@command -v tar

build:
	@find src web scripts -name '*.mjs' -exec $(NODE) --check {} +

test:
	$(NODE) --test

serve:
	$(NODE) scripts/serve.mjs

exact prove stress arena:
	$(NODE) scripts/linebound.mjs $@

analyze tree-proof:
	$(NODE) scripts/linebound.mjs $@ $(if $(POSITION),"$(POSITION)")

verify-proof:
	$(NODE) scripts/linebound.mjs $@ $(if $(POSITION),"$(POSITION)") $(if $(PROOF),"$(PROOF)")

demo:
	$(NODE) scripts/linebound.mjs demo

bench: stress arena

acceptance:
	$(NODE) scripts/linebound.mjs acceptance "$(EVIDENCE)"

verify:
	$(NODE) scripts/linebound.mjs verify "$(EVIDENCE)"

negative:
	@mkdir -p build
	$(NODE) scripts/negative.mjs "$(EVIDENCE)" build/negative.json

browser:
	$(NODE) scripts/browser.mjs "$(BROWSER_OUT)"

docs:
	$(NODE) scripts/diagrams.mjs

release: verify negative
	bash scripts/package.sh "$(EVIDENCE)" "$(RELEASE_OUT)"
