# MarketMaster Academy

A static, browser-based recreation of MarketMaster Academy with a TradingView-inspired trading workspace. It has no required paid domain and no build step for the website.

## Included

- TradingView Lightweight Charts 5.3.0 powers the expandable candlestick workspace, ticker search, chart intervals, volume, crosshair, zoom/pan, moving averages, drawing tools, and draggable take-profit / stop-loss levels. The chart includes TradingView attribution.
- Portfolio, open positions, paper trade history, and account growth.
- Practice Arena with Chart Call, an ongoing CEO company simulator with candle-by-candle decisions and bankruptcy, and Mystery Market Stock Wordle with letter-by-letter tile input.
- Four detailed Academy lessons with estimated reading times: Market Basics (4 min), Reading a Chart (5 min), Building a Portfolio (5 min), and Risk Management (6 min).
- Responsive desktop and mobile layouts. Simulator progress and the daily puzzle are saved in each visitor’s browser.
- Animated stock-market companion that offers page-specific guidance and grows from correct practice answers and paper-trade milestones.

## Publish the website with GitHub Pages

1. Create a GitHub repository and copy `index.html` into its root.
2. In **Settings → Pages**, select **Deploy from a branch**, choose the default branch and `/ (root)`, then save.
3. GitHub Pages provides an `https://<account>.github.io/<repository>/` address. You do not need to buy a domain.

The Market page opens the official TradingView Advanced Chart for stocks. US stock charts may use limited real-time Cboe data, while other instruments may be delayed. Search inside the widget. The widget does not expose prices to the simulator or its order ticket. Select Paper chart for the separate simulated chart and paper orders. Select Live crypto in the Market simulator to load Kraken public spot candles and stream updates without an API key. The crypto search covers online USD pairs available from Kraken. Data availability and usage terms apply. No real orders are sent. Deploy the Worker below to search Alpaca’s active stock and crypto catalog and load live quotes and chart bars. Without it, search still accepts any typed symbol, but only the built-in popular suggestions are available and new symbols have no price data. The Worker receives the market-data key privately; never place provider keys in `index.html` or the GitHub repository.

The AI Screenshot button captures the chart, plays a scan animation, and gives a local rule-based educational read. It does not call an AI model yet. A real AI breakdown needs a server-side AI endpoint and credentials; those must not be put in the public page source.

## Stock data and deployment limitations

The optional stock-data proxy is a starting point for a properly licensed deployment. The chart and symbol search can use Alpaca through a small Cloudflare Worker proxy. The Worker searches Alpaca’s active US equity and crypto asset catalogs, requests stock quotes and bars from the IEX feed, requests supported crypto pairs from Alpaca crypto data, and keeps the API credentials server-side. Availability follows Alpaca’s supported market-data universe; this is not a catalog of every global listing or every crypto token.

Before deploying, verify account eligibility and obtain permission for any public display or redistribution from the data provider. Alpaca brokerage accounts have age requirements. Do not create a brokerage account on behalf of a minor or share credentials. The existing proxy is not ready for public use without access controls, rate limiting, and data rights review.

1. Use only credentials from an eligible account authorized for the intended use. The no-cost Basic data plan provides real-time IEX data for US stocks; IEX is one exchange and is not the consolidated feed for all US exchanges.
2. In the repository folder, install Wrangler and authenticate to your Cloudflare account:

   ```sh
   npm install --save-dev wrangler
   npx wrangler login
   ```

3. Save both Alpaca credentials as Cloudflare Worker secrets, then deploy the included `worker.js`:

   ```sh
   npx wrangler secret put APCA_API_KEY_ID
   npx wrangler secret put APCA_API_SECRET_KEY
   npx wrangler deploy
   ```

   Wrangler prints the Worker’s `https://…workers.dev` address. Cloudflare’s free `workers.dev` address avoids buying a domain.
4. Open the GitHub Pages site, choose **Connect market data**, and enter that Worker URL. The page then requests an updated quote every 5 seconds and refreshes chart history every 60 seconds. During the regular US stock session (9:30 a.m.–4:00 p.m. Eastern), the latest quote updates the active candle; crypto quotes update continuously. Stock charts insert blank time points between sessions so closed-market periods are visible. If no Worker is connected, it clearly labels the display as illustrative demo data.

Keep the API key and secret out of GitHub. Before sharing a market-data connection with a larger public audience, check Alpaca’s current rate limits and display/redistribution terms. The Worker is a data proxy only: orders, balances, and risk-level closes in this app remain local paper simulations and do not reach a brokerage.

## Data notes

TradingView’s hosted widget provides its own chart and market data, which may be delayed depending on the exchange. It does not accept custom chart overlays or expose prices to the simulator. This recreation uses its own chart renderer so the take-profit and stop-loss levels can be drawn on top of connected market data. Alpaca’s free IEX feed is real-time for IEX quotes, but it is not full-market consolidated data. Broader SIP coverage may require a paid subscription.

All paper balances and trades are illustrative and stored in that browser’s `localStorage`; they do not sync across devices. Nothing in the app places real trades or predicts future prices.
