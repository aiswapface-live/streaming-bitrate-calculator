# Streaming Bitrate Calculator for OBS

A dependency-free, browser-based planning calculator for one H.264 video stream with AAC audio. It estimates the OBS **video** bitrate and sustained upload capacity, with presets for Twitch and YouTube Live plus custom values. It accounts for simultaneous uploads, protocol overhead and reserved bandwidth. All calculations are local, with no account, camera, microphone, tracking, requests or storage in this standalone version.

[Use the hosted calculator](https://aiswapface.live/tools/streaming-bitrate-calculator) · [OBS capture and virtual-camera setup guide](https://aiswapface.live/guides/obs-face-swap)

## Run locally

Clone or download this repository and open `index.html` in a modern browser. No server, packages, build step, network connection or API key is required. A local server is optional (e.g. `python3 -m http.server 8000`, then open `http://localhost:8000`). Some browsers restrict clipboard access to secure contexts; use the manual copy fallback if necessary.

## Inputs and behavior

1. Select Twitch, YouTube Live or Custom, then 720p or 1080p and 30 or 60 fps.
2. Adjust video/audio bitrate if needed. Enter your measured sustained upload, and other uploads (e.g. a cloud camera session) separately.
3. Enter the recommended **video** bitrate in OBS; set audio separately. When the original target exceeds the budget, the calculator lowers it to the nearest 50 kbps allowed by the planning minimum, or offers a lower resolution/frame rate. If no supported setting fits, it provides no recommendation.

## Calculation

Units are decimal: 1 Mbps = 1,000 kbps. Let V and A be video and audio kbps, O the overhead fraction, E other uploads in Mbps, R reserved headroom, U measured upload in Mbps.

```text
W = (V + A) / 1000 × (1 + O)
Required upload = (W + E) / (1 − R)
Video budget = max(0, (U × (1 − R) − E) × 1000 / (1 + O) − A)
Stream GB/hour = W × 0.45
```

Headroom is reserved once; E is already a measured rate and receives no extra overhead. Recommendations round down to 50 kbps when adjusted. Displayed upload requirements round up to 0.01 Mbps.

### Worked examples

| Setup | Recommended video | Needed upload |
|---|---:|---:|
| Twitch 1080p60, no measured upload | 6,000 kbps | 8.63 Mbps |
| Same plus 2 Mbps other upload | 6,000 kbps | 11.30 Mbps |
| Same, measured upload 8 Mbps and no other upload | 5,550 kbps | 8.00 Mbps |

## Presets and limits

Platform guidance checked **2026-12-30**:
- [Twitch Broadcasting Guidelines](https://help.twitch.tv/s/article/broadcasting-guidelines?language=en_US) — guidance, not hard video bitrate limits; 160 kbps AAC maximum, 96 kbps recommended for compatibility.
- [YouTube live encoder settings](https://support.google.com/youtube/answer/2853702?hl=en) — H.264 minimum/recommended rows and 128 kbps stereo AAC recommendation.
- [OBS connection troubleshooting](https://obsproject.com/kb/stream-connection-troubleshooting/) — practical bandwidth guidance.

Default 5% protocol overhead and 25% headroom, plus a 500 kbps planning floor for Twitch and Custom, are tool assumptions — not platform requirements. YouTube minimums are enforced. HEVC, AV1, HDR, adaptive/multi-bitrate delivery, 1440p/4K, variable bitrate bursts and multistreaming are outside this version's scope. A fitting result is not a guarantee of a stable stream; test actual scenes and monitor dropped frames.

## Tests and structure

Run `node --test test/calculator.test.js` (Node.js 18+; no dependencies). The tests exercise default estimates, measured upload, concurrent uploads, platform minimums, low budgets, rounding and alternate rows.

- `calculator.js`: pure preset data and calculation/decision functions.
- `app.js`: standalone UI, validation, copy/reset, input interactions.
- `index.html` and `styles.css`: responsive browser interface.
- `test/calculator.test.js`: reproducible arithmetic and decision tests.

This is a standalone open-source calculator maintained by AISwapFace, not the source code of the AISwapFace service or its website engine. No proprietary server code, credentials, AI service integration or user data is included.

## License

[MIT](LICENSE)

