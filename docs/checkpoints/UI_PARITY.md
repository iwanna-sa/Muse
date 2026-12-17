# Muse V2.1 · Phase 3 UI comparison

## Method

The local production Next.js build was checked in Chromium on Linux. The visual references were the previously approved Muse V2.1 exports, including mobile frames 42:53010, 42:53011 and 7:6517, desktop frames 42:53015 and 6:895, and the paired dark Discover examples. Design files remain outside this repository.

The automated run covered three screens, two languages, four theme conditions and eight browser viewports. All 192 combinations passed. The checks measure document width, language, background token resolution, loading of actual Inter and Noto Sans Thai glyphs, and browser exceptions. They also check compact versus rail navigation on Discover. The four conditions are explicit light on a dark system, explicit dark on a light system, and System with both operating system preferences.

| CSS viewport | Scope |
| --- | --- |
| 320 × 568, 360 × 800, 390 × 844, 430 × 932 | Compact mobile web |
| 768 × 1024, 1024 × 768 | Tablet portrait and landscape |
| 1440 × 900, 1920 × 1080 | Desktop web |

Run `npm run verify` followed by `MUSE_CAPTURE_DIR=coverage/parity npm run test:parity` from the root. Set `CHROME_PATH` if the installed browser is Chromium. The capture option writes 24 screenshots for visual inspection at 390 and 1440 px, in explicit light and dark themes and both languages. The test selects theme conditions directly. The separate gallery test covers switching and persistence.

## Visual review

All 24 captures were inspected. No horizontal clipping of the main document or overlapping action labels was observed. Screenshots cover a bounded viewport. A long sheet may require vertical scrolling. This is a qualitative comparison with known differences.

| Screen | Matched elements | Observed differences |
| --- | --- | --- |
| S01 · Welcome | Five local interface illustrations, primary sign-up, secondary login, guest option and bilingual tagline. Stacked mobile layout becomes split on desktop. | The live toolbar replaces simulated device time. Theme, language and demo controls and the mock label use additional vertical space. The collage crops adjust to the viewport. |
| S02 · Sign-in | Outlined provider and passwordless actions, masked sample, visibility toggle, recovery, primary action and sign-up link. Dark background and light form contrast remain distinct. | The prototype's language pill becomes a compact switch. Desktop recovery text is left-aligned and mobile recovery is centered. No live provider or text entry is enabled for credentials. |
| S06 · Discover | Two columns and five bottom actions at 390 px. Five columns, leading rail and top search at 1440 px. Active feed chip and original card colors remain recognizable across themes. | The demo role control and mock label shift the first row. Card metadata is condensed. Thai labels surround original English illustration text. |

NOT TESTED on installed Android or iOS apps. Browser viewport resizing does not verify native keyboard behavior, safe-area insets, hardware Back, swipe gestures or screen readers. Recheck these on supported devices before closing the phase gate.
