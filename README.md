# NexusDrive dashboard: React and TypeScript UI for a delivery ETA model

This is the web dashboard for [NexusDrive](https://github.com/Muhammad-Hamza-Khan-03/NexusDrive), a machine learning prototype that predicts last-mile delivery ETA and delay risk. It is a single-page React 19 and TypeScript app built with Vite and Tailwind CSS. You pick a route in Lahore, a traffic level and an area type; the app fetches live weather, sends one request to the NexusDrive FastAPI service, and shows the predicted ETA with an "On track" or "Delay likely" flag.

**Topics:** React · TypeScript · Vite · Tailwind CSS · frontend · REST API integration · Open-Meteo API · OpenStreetMap · machine learning UI · logistics dashboard

[Model API repo](https://github.com/Muhammad-Hamza-Khan-03/NexusDrive) · [ETL pipeline repo](https://github.com/Muhammad-Hamza-Khan-03/NexusDrive-ETL-pipeline-Airflow) · [Project overview](https://github.com/Muhammad-Hamza-Khan-03/NexusDrive-Meta)

![NexusDrive dashboard](./images/Screenshot%202025-11-12%20at%2011-47-01%20nexusdrive-frontend.png)

*Earlier version of the interface. Current screenshots and a demo video are in the [API README](https://github.com/Muhammad-Hamza-Khan-03/NexusDrive#readme).*

## What it does

- **Route:** choose a start and destination from six Lahore areas; the distance is computed in the browser with the haversine formula.
- **Conditions:** pick traffic (Light, Normal, Heavy, Congested) and area type (Residential, Commercial, Industrial). Live weather for the destination comes from the Open-Meteo API, with no API key.
- **Prediction:** one click sends the request to `POST /predict` and shows the ETA and the delay flag.
- **Model section:** shows the recorded evaluation metrics and the limits of the training data.
- **History:** keeps this session's predictions, newest first.
- **API status:** checks `GET /health` every 30 seconds and says when the API is offline.

## Architecture

```mermaid
flowchart LR
  user([User]) --> ui["React dashboard<br/>(single page)"]
  ui -->|"lat / lng"| meteo[("Open-Meteo API")]
  meteo -->|"humidity, cloud, wind, rain"| label["Weather label<br/>(same rules as training)"]
  label --> ui
  ui --> features["Build features<br/>haversine distance,<br/>hour and weekday as sin/cos"]
  features -->|POST /predict| api["NexusDrive FastAPI"]
  api -->|"ETA + delay flag"| ui
  ui -->|"every 30 s"| health["GET /health"]
  ui --> osm[("OpenStreetMap embed")]
```

The useful detail for anyone building a UI on top of a model: the browser rebuilds exactly the features the model was trained on. Weather labels use the same thresholds as the training code, traffic choices map to the training vocabulary (`Low`, `Medium`, `High`, `Jam`), and time is sent as sine and cosine of the hour and weekday. If the UI and the training code disagree on a feature, the model silently gives worse answers.

## Tech stack

| Layer | Tools |
|---|---|
| UI | React 19, TypeScript 5.9, Tailwind CSS 4, Lucide icons, Barlow fonts |
| Build | Vite 7, ESLint |
| Data | Open-Meteo forecast API (live weather), OpenStreetMap embed (map) |
| Backend | NexusDrive FastAPI service (separate repository) |

## Run it locally

Start the API first (see the [API README](https://github.com/Muhammad-Hamza-Khan-03/NexusDrive#run-it-locally)), then:

```bash
git clone https://github.com/Muhammad-Hamza-Khan-03/NexusDrive-Web-frontend.git
cd NexusDrive-Web-frontend
npm install
npm run dev          # http://localhost:3000
```

The API address defaults to `http://127.0.0.1:8000`. To point elsewhere, create `.env.local` with `VITE_API_URL=https://your-api`.

| Command | Does |
|---|---|
| `npm run dev` | Dev server with hot reload on port 3000 |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run lint` | Run ESLint |

## Request the dashboard sends

```json
{
  "order_id": 48213, "distance_km": 8.4,
  "relative_humidity_2m (%)": 62, "cloud_cover (%)": 40,
  "wind_speed_10m (km/h)": 12, "precipitation (mm)": 0,
  "accept_hour_sin": 0.5, "accept_hour_cos": -0.87,
  "accept_dow_sin": 0.43, "accept_dow_cos": -0.9,
  "Weather_Label": "Sunny", "Traffic_Label": "Medium",
  "city": "Lahore", "aoi_type": 1
}
```

Response: `{"order_id": 48213, "city": "Lahore", "Predicted_ETA": 2.41, "Predicted_Delay": 0}`

## Limits

- The model was trained on Chinese delivery data, so Lahore results are illustrative.
- Only short urban routes (about 25 km or less) give meaningful ETAs.
- The model returns no confidence score, so the dashboard shows none.
- History lives in memory and is lost on reload.

## Project layout

```
src/components/Dashboard.tsx   the whole page: inputs, weather, request, results, history
src/App.tsx, src/main.tsx      entry point
src/index.css                  Tailwind theme and component styles
index.html                     meta tags and no-JavaScript fallback text
vite.config.ts                 Vite, React and Tailwind plugins, port 3000
```

## What this project shows

- Connecting a React UI to a machine learning REST API and handling offline and error states.
- Reproducing training-time feature engineering in the browser.
- Using a public data API (Open-Meteo) without a key or backend proxy.
- Presenting model output with its limits instead of overstating accuracy.

## Author

Muhammad Hamza Khan, Full-Stack AI Engineer, Lahore, Pakistan · [Portfolio](https://muhammadhamzakhan.vercel.app/) · [LinkedIn](https://www.linkedin.com/in/muhammadhamzakhan/) · [GitHub](https://github.com/Muhammad-Hamza-Khan-03)
