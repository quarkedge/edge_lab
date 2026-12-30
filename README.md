# Quark — split project

index.html            markup only (about 825 lines)
css/base.css          main stylesheet
css/features.css      all later styles, in the original order (order matters, later rules override earlier ones)
js/core.js            shared helpers, config, cache, theme
js/auth.js            login, profile, account modals
js/trades.js          trade modal, notes, saving
js/instruments.js     instruments view, My Platforms launcher
js/market-news.js     Market News feed
js/tools-picker.js    tools picker, full-screen tools
js/tradingview.js     TradingView widgets
js/trader-tools.js    charges, position, R:R, market status
js/broker.js          broker portfolio, funds, ledger
js/sidebar-nav.js     sidebar navigation
js/*.js (others)      small UI scripts (calendar events, nav, FAQ, blogs, account menu)

Rules:
- The scripts load in the order listed in index.html. Do not reorder them, because they share global variables.
- The Firebase AI module script stays inline in index.html so the page also works when opened by double-click (file://).
- When serving online, upload the whole folder.
