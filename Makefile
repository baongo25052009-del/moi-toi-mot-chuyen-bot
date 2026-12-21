.PHONY: help lint typecheck test smoke video sound qa ricksclips stills research evolve clean-locks

STORY ?= stories/v24-sample-whatif-moi-nguoi-thay-con-so-noi-doi.json
MP4 ?= out/s-ra-sao-n-u-ai-n-i-d-i-s-hi-n-n-tr-n-u-shorts/s-ra-sao-n-u-ai-n-i-d-i-s-hi-n-n-tr-n-u-shorts-candidate.mp4
SCALE ?= 540p
UPSCALE ?= 1080p
CHUNK_FRAMES ?= 120
CONCURRENCY ?= 2

help:
	@echo "Mỗi Tối Một Chuyện — Pipeline Commands:"
	@echo "  make lint                              Type-check + schema & code hygiene"
	@echo "  make test                              Run full unit test suite"
	@echo "  make smoke                             Run 5-second smoke render + SSIM check"
	@echo "  make video STORY=stories/<file>.json   Render Full HD 1080x1920 BT.709 video + SRT + metadata"
	@echo "  make sound STORY=stories/<file>.json   Fast 15s Studio Acoustic v5 + Ngọc Huyền audio master & QA"
	@echo "  make qa MP4=out/<slug>/<file>.mp4      Run full automated fail-closed QA gate (Codec + Loudness + Silence + Whisper ASR + OCR)"
	@echo "  make stills STORY=stories/<file>.json  Render per-shot visual review sheet"
	@echo "  make research [URL=<youtube-url>]      Download & reverse-engineer viral 2.5D Shorts (0 VND)"
	@echo "  make evolve [URL=<youtube-url>]        Self-evolving 2.5D R&D agent: new 3D worlds + self-tested FX code"

lint:
	npm run typecheck
	python3 -m py_compile scripts/tts.py scripts/gen_audio_assets.py

typecheck:
	npm run typecheck

test:
	npm run typecheck
	npm test

smoke:
	BEAN_GL=swangle BEAN_CONCURRENCY=$(CONCURRENCY) npx tsx scripts/qa/smoke-render.ts

video:
	@test -f "$(STORY)" || (echo "Missing STORY=$(STORY)" && exit 1)
	BEAN_GL=swangle BEAN_CONCURRENCY=$(CONCURRENCY) npx tsx scripts/autopilot/chunk-render.ts "$(STORY)" --lane=shorts --scale=$(SCALE) --upscale=$(UPSCALE) --chunk-frames=$(CHUNK_FRAMES)

sound:
	@test -f "$(STORY)" || (echo "Missing STORY=$(STORY)" && exit 1)
	npx tsx scripts/qa/sound-preview.ts "$(STORY)"

qa:
	@test -f "$(MP4)" || (echo "Missing MP4=$(MP4)" && exit 1)
	npx tsx scripts/qa/self-check.ts "$(MP4)" || true
	npx tsx scripts/qa/full-gate.ts "$(MP4)"
	npx tsx scripts/qa/visual-pixel-qa.ts "$(MP4)"

ricksclips:
	@test -f "$(MP4)" || (echo "Missing MP4=$(MP4)" && exit 1)
	python3 scripts/qa/still_frame.py "$(MP4)" || true
	python3 -c "import cv2" 2>/dev/null && python3 scripts/qa/smooth_camera.py "$(MP4)" || echo "Note: install opencv-python-headless to run smooth_camera.py"

stills:
	@test -f "$(STORY)" || (echo "Missing STORY=$(STORY)" && exit 1)
	BEAN_GL=swangle npx tsx scripts/qa/story-stills.ts "$(STORY)"

research:
	npx tsx scripts/autopilot/research-viral-channels.ts $(if $(URL),--url=$(URL),)

evolve:
	npx tsx scripts/autopilot/evolution-agent.ts --mode=full $(if $(URL),--url=$(URL),)

clean-locks:
	rm -f state/render.lock
