# QuánPay — convenience targets. Run on a machine with Rust + stellar-cli.
.PHONY: help build test fmt clean deploy e2e token fe fe-build

help:
	@echo "QuánPay make targets:"
	@echo "  make build    - build the Soroban contract (wasm32v1-none)"
	@echo "  make test     - run contract unit tests (5 cases)"
	@echo "  make deploy   - deploy to Testnet, write deployments.json + frontend/.env"
	@echo "  make e2e      - end-to-end proof on Testnet (money moves, receipt, replay block)"
	@echo "  make token    - OPTIONAL: create a custom TESTUSD SAC token"
	@echo "  make fe       - run the frontend dev server"
	@echo "  make fe-build - typecheck + production build of the frontend"

build:
	stellar contract build

test:
	cargo test

fmt:
	cargo fmt

clean:
	cargo clean

deploy:
	bash scripts/deploy.sh

e2e:
	bash scripts/e2e.sh

token:
	bash scripts/optional-testusd-token.sh

fe:
	cd frontend && npm install && npm run dev

fe-build:
	cd frontend && npm install && npm run build
