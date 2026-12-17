import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, Info, Loader2, Truck, X } from "lucide-react";

const API = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000";

type Place = { name: string; lat: number; lng: number };
// Approximate neighbourhood centres in Lahore. The model is last-mile, so routes stay short (about 3-21 km).
const CITY = "Lahore";
const PLACES: Place[] = [
  { name: "Gulberg", lat: 31.512, lng: 74.344 },
  { name: "Johar Town", lat: 31.4697, lng: 74.2728 },
  { name: "Model Town", lat: 31.483, lng: 74.326 },
  { name: "DHA Phase 5", lat: 31.4766, lng: 74.4081 },
  { name: "Garden Town", lat: 31.496, lng: 74.32 },
  { name: "Walled City", lat: 31.5889, lng: 74.3147 },
];
// UI level -> the labels the model was trained on (its "traffic" is a time-of-day proxy: night, midday, morning rush, evening rush).
const TRAFFIC = ["Light", "Normal", "Heavy", "Congested"] as const;
const TRAFFIC_LABEL: Record<(typeof TRAFFIC)[number], string> = { Light: "Low", Normal: "Medium", Heavy: "High", Congested: "Jam" };
const AREAS = [{ v: 1, l: "Residential" }, { v: 2, l: "Commercial" }, { v: 3, l: "Industrial" }];

type Weather = { humidity: number; cloud: number; wind: number; rain: number; label: string };
type Result = { order_id: number; city: string; Predicted_ETA: number; Predicted_Delay: number; from: string; to: string; km: number; at: string };

const eta = (n: number) => (Number.isFinite(n) ? n.toFixed(2) : "n/a");
const km = (a: Place, b: Place) => {
  const r = 6371, d = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(d(b.lat - a.lat) / 2) ** 2 + Math.cos(d(a.lat)) * Math.cos(d(b.lat)) * Math.sin(d(b.lng - a.lng) / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

// Mirrors the label rules used to build the training data (mock/weather_generator.py): same thresholds, wind in km/h, same vocabulary.
type Current = Record<string, number>;
const weatherLabel = (c: Current): string => {
  const rh = c.relative_humidity_2m, low = c.cloud_cover_low ?? 0, cc = c.cloud_cover, ws = c.wind_speed_10m, pr = c.precipitation;
  if (rh > 90 && low > 80 && ws < 2) return "Fog";
  if (ws > 12 && pr > 2) return "Stormy";
  if (ws > 10 && pr < 0.1 && rh < 40) return "Sandstorms";
  if (ws >= 6 && ws <= 12 && pr < 1) return "Windy";
  if (cc > 70 && pr < 1) return "Cloudy";
  if (cc < 30 && c.is_day === 1) return "Sunny";
  return "Cloudy";
};

const SECTIONS = [["predict", "Predict"], ["conditions", "Conditions and route"], ["model", "Model"], ["history", "History"]] as const;

const Section = ({ id, title, note, children }: { id?: string; title: string; note?: React.ReactNode; children: React.ReactNode }) => (
  <section id={id} className="scroll-mt-24 py-2">
    <div className="mb-4 flex items-baseline justify-between gap-3 border-b-2 border-ink pb-2">
      <h2 className="font-display text-3xl font-semibold tracking-tight">{title}</h2>
      {note && <span className="text-sm text-muted">{note}</span>}
    </div>
    {children}
  </section>
);

const CitySelect = ({ label, value, onChange }: { label: string; value: string; onChange: (c: string) => void }) => (
  <label className="relative block min-w-0">
    <span className="mb-1 block text-sm text-white/75">{label}</span>
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}
      className="w-full cursor-pointer appearance-none truncate rounded-md bg-transparent py-1 pr-9 font-display text-5xl font-bold leading-none text-white sm:text-6xl">
      {PLACES.map(p => <option key={p.name}>{p.name}</option>)}
    </select>
    <ChevronDown className="pointer-events-none absolute bottom-2.5 right-1 size-6 text-signal" aria-hidden />
  </label>
);

export default function Dashboard() {
  const [active, setActive] = useState<string>("predict");
  const signRef = useRef<HTMLDivElement>(null);
  const howRef = useRef<HTMLDialogElement>(null);
  const [from, setFrom] = useState(PLACES[0]);
  const [to, setTo] = useState(PLACES[1]);
  const [traffic, setTraffic] = useState<(typeof TRAFFIC)[number]>("Normal");
  const [area, setArea] = useState(1);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [wxError, setWxError] = useState(false);
  const [api, setApi] = useState<"checking" | "up" | "down">("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<Result[]>([]);
  const distance = useMemo(() => km(from, to), [from, to]);

  useEffect(() => {
    const ping = () => fetch(`${API}/health`).then(r => setApi(r.ok ? "up" : "down")).catch(() => setApi("down"));
    ping(); const t = setInterval(ping, 30000); return () => clearInterval(t);
  }, []);

  useEffect(() => {
    // Active section = the last one whose top has passed 35% of the viewport; the page bottom always means the last section.
    const update = () => {
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
      if (atEnd) return setActive(SECTIONS[SECTIONS.length - 1][0]);
      let cur: string = SECTIONS[0][0];
      for (const [id] of SECTIONS) if ((document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= innerHeight * 0.35) cur = id;
      setActive(cur);
    };
    update(); addEventListener("scroll", update, { passive: true }); addEventListener("resize", update);
    return () => { removeEventListener("scroll", update); removeEventListener("resize", update); };
  }, []);

  const loadWeather = useCallback(() => {
    setWeather(null); setWxError(false);
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${to.lat}&longitude=${to.lng}&current=relative_humidity_2m,cloud_cover,cloud_cover_low,wind_speed_10m,wind_gusts_10m,precipitation,shortwave_radiation,is_day&timezone=auto`;
    fetch(u).then(r => r.json()).then(d => {
      if (!d.current) throw new Error("no data");
      const c = d.current;
      setWeather({ humidity: c.relative_humidity_2m, cloud: c.cloud_cover, wind: c.wind_speed_10m, rain: c.precipitation, label: weatherLabel(c) });
    }).catch(() => setWxError(true));
  }, [to]);
  useEffect(loadWeather, [loadWeather]);

  const predict = async () => {
    if (!weather) return;
    setBusy(true); setError(null);
    const now = new Date(), h = now.getHours(), d = now.getDay();
    const payload = {
      order_id: Math.floor(Math.random() * 90000) + 10000, distance_km: +distance.toFixed(2),
      "relative_humidity_2m (%)": weather.humidity, "cloud_cover (%)": weather.cloud, "wind_speed_10m (km/h)": weather.wind, "precipitation (mm)": weather.rain,
      accept_hour_sin: Math.sin((2 * Math.PI * h) / 24), accept_hour_cos: Math.cos((2 * Math.PI * h) / 24),
      accept_dow_sin: Math.sin((2 * Math.PI * d) / 7), accept_dow_cos: Math.cos((2 * Math.PI * d) / 7),
      Weather_Label: weather.label, Traffic_Label: TRAFFIC_LABEL[traffic], city: CITY, aoi_type: area,
    };
    try {
      const res = await fetch(`${API}/predict`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!res.ok) throw new Error(`Prediction service returned ${res.status}`);
      const j = await res.json();
      const r: Result = { ...j, from: from.name, to: to.name, km: payload.distance_km, at: now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) };
      setResult(r); setHistory(p => [r, ...p].slice(0, 6));
      const el = signRef.current;
      if (el && el.getBoundingClientRect().bottom < 120) el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    } catch (e) {
      setError(e instanceof Error && e.message.startsWith("Prediction") ? e.message : "Can't reach the prediction service. Start the API and try again.");
    } finally { setBusy(false); }
  };

  const status = { checking: ["bg-muted", "Checking API"], up: ["bg-sign", "API connected"], down: ["bg-alert", "API offline"] }[api];
  const stale = result && (result.from !== from.name || result.to !== to.name);
  const conditions = weather ? [["Sky", weather.label], ["Humidity", `${weather.humidity}%`], ["Wind", `${weather.wind} km/h`], ["Rain", `${weather.rain} mm`]] : [];

  const howBtn = (
    <button onClick={() => howRef.current?.showModal()} className="press mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-md text-sm font-semibold text-white underline decoration-white/50 underline-offset-4 hover:decoration-white">
      <Info className="size-4" aria-hidden />How a prediction is made
    </button>
  );

  const predictBtn = (cls: string) => (
    <button onClick={predict} disabled={busy || !weather || api === "down"}
      className={`press flex items-center justify-center gap-2 rounded-xl px-6 py-4 font-display text-2xl font-bold disabled:cursor-not-allowed disabled:opacity-55 ${cls}`}>
      {busy && <Loader2 className="size-5 animate-spin" aria-hidden />}{busy ? "Predicting" : "Predict ETA"}
    </button>
  );

  return (
    <div className="on-paper mx-auto max-w-6xl px-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
      <header className="sticky top-0 z-20 -mx-4 border-b border-line bg-paper/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="grid size-9 place-items-center rounded-lg bg-ink text-signal"><Truck className="size-5" aria-hidden /></div>
            <div className="leading-tight">
              <h1 className="font-display text-2xl font-bold tracking-tight">NexusDrive</h1>
              <p className="hidden text-sm text-muted lg:block">Delivery ETA and delay-risk prediction</p>
            </div>
          </div>
          <nav className="-mr-1 flex min-w-0 gap-1 overflow-x-auto" aria-label="Page sections">
            {SECTIONS.map(([id, label]) => (
              <a key={id} href={`#${id}`} aria-current={active === id ? "location" : undefined}
                className={`press shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ${active === id ? "bg-ink text-white" : "text-muted hover:text-ink"}`}>{label}</a>
            ))}
          </nav>
          <div role="status" className="hidden shrink-0 items-center gap-2 text-sm text-muted md:flex"><span className={`size-2.5 rounded-full ${status[0]}`} />{status[1]}</div>
        </div>
      </header>

      <main className="space-y-12 pt-6 sm:pt-8">
        <div id="predict" ref={signRef} className="scroll-mt-20">
          <div className="sign px-6 pb-7 pt-7 sm:px-10 sm:pb-9 sm:pt-9">
            <div className="grid items-end gap-5 sm:grid-cols-[1fr_minmax(7rem,1.1fr)_1fr]">
              <CitySelect label="From" value={from.name} onChange={c => setFrom(PLACES.find(p => p.name === c)!)} />
              <div className="order-last flex items-center gap-3 pb-3 sm:order-none sm:flex-col sm:items-stretch sm:gap-2">
                <div className="centreline flex-1 sm:flex-none" aria-hidden />
                <p className="shrink-0 text-center font-display text-2xl font-semibold tabular-nums text-signal">{distance.toFixed(0)} km</p>
              </div>
              <CitySelect label="To" value={to.name} onChange={c => setTo(PLACES.find(p => p.name === c)!)} />
            </div>
            <div className="mt-8 grid gap-6 border-t border-white/25 pt-6 sm:grid-cols-[1.2fr_1fr] sm:items-end">
              <div>
                {error ? (
                  <div role="alert" className="flex gap-2 rounded-lg bg-black/25 p-4 text-base"><AlertTriangle className="mt-0.5 size-5 shrink-0 text-signal" aria-hidden />{error}</div>
                ) : result ? (
                  <div key={result.order_id} className="enter">
                    <p className="text-sm text-white/75">Predicted ETA (model output){stale ? " · for the previous route, press Predict ETA to update" : ""}</p>
                    <p className="font-display text-[clamp(5rem,16vw,9.5rem)] font-bold leading-[0.9] tabular-nums">{eta(result.Predicted_ETA)}</p>
                    <p className="mt-2 text-sm text-white/75">{result.from} to {result.to}, order #{result.order_id}, {result.at}</p>
                    {howBtn}
                  </div>
                ) : (
                  <div>
                    <p className="font-display text-[clamp(3rem,9vw,5.5rem)] font-bold leading-[0.95] text-white/90">No prediction yet</p>
                    <p className="mt-3 max-w-md text-base text-white/80">Pick a route, set the conditions below, then press Predict ETA.</p>
                    {howBtn}
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-4 sm:items-end">
                {result && !error && (
                  <div key={`b${result.order_id}`} className={`enter inline-flex items-center gap-2 self-start rounded-full px-5 py-2.5 font-display text-2xl font-semibold sm:self-end ${result.Predicted_Delay ? "bg-alert text-white" : "bg-white text-sign"}`}>
                    {result.Predicted_Delay ? <AlertTriangle className="size-5" aria-hidden /> : <CheckCircle2 className="size-5" aria-hidden />}{result.Predicted_Delay ? "Delay likely" : "On track"}
                  </div>
                )}
                {predictBtn("w-full bg-signal text-ink hover:bg-[#ffd633] sm:w-auto sm:min-w-56")}
              </div>
            </div>
          </div>
          {api === "down" && <p className="mt-3 text-sm font-medium text-alert">The prediction API is offline. Start it on {API} to continue.</p>}
        </div>

        <Section id="conditions" title="Conditions and route" note="Set these, then predict">
          <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
            <div className="space-y-7">
              <div className="grid gap-5 sm:grid-cols-[1.5fr_1fr]">
                <div>
                  <p className="mb-1.5 text-sm font-semibold">Traffic</p>
                  <div className="grid grid-cols-4 gap-1 rounded-lg bg-white p-1 ring-1 ring-line" role="group" aria-label="Traffic">
                    {TRAFFIC.map(t => <button key={t} onClick={() => setTraffic(t)} aria-pressed={traffic === t} className={`press rounded-md px-1 py-2.5 text-sm font-semibold ${traffic === t ? "bg-sign text-white" : "text-muted hover:text-ink"}`}>{t}</button>)}
                  </div>
                </div>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold">Area type</span>
                  <select className="w-full rounded-lg bg-white px-3 py-3 text-base ring-1 ring-line" value={area} onChange={e => setArea(+e.target.value)}>{AREAS.map(a => <option key={a.v} value={a.v}>{a.l}</option>)}</select>
                </label>
              </div>
              <div>
                <div className="mb-3 flex items-baseline justify-between gap-3"><h3 className="font-display text-2xl font-semibold">Weather in {to.name}</h3><span className="text-sm text-muted">Live, from Open-Meteo</span></div>
                {wxError ? (
                  <div className="flex items-center justify-between gap-3 text-base font-medium text-alert"><span>Live weather is unavailable, so predictions are paused.</span><button onClick={loadWeather} className="press rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">Retry</button></div>
                ) : !weather ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map(i => <div key={i} className="h-14 animate-pulse rounded-lg bg-line" />)}</div>
                ) : (
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                    {conditions.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="font-display text-3xl font-semibold leading-tight">{v}</dd></div>)}
                  </dl>
                )}
              </div>
              {predictBtn("w-full bg-ink text-white hover:bg-black")}
            </div>
            <figure>
              <iframe title={`Map of ${from.name} to ${to.name}`} loading="lazy" className="h-[340px] w-full rounded-xl border-0 ring-1 ring-line"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${Math.min(from.lng, to.lng) - 0.05},${Math.min(from.lat, to.lat) - 0.035},${Math.max(from.lng, to.lng) + 0.05},${Math.max(from.lat, to.lat) + 0.035}&layer=mapnik&marker=${to.lat},${to.lng}`} />
              <figcaption className="mt-2 text-sm text-muted">{from.name} to {to.name}, {distance.toFixed(0)} km straight line. Marker shows the destination. Neighbourhood positions are approximate, and the model uses straight-line distance, not road distance. Map by OpenStreetMap.</figcaption>
            </figure>
          </div>
        </Section>

        <Section id="model" title="Model" note="Evidence behind the numbers">
          <h3 className="mb-3 font-display text-2xl font-semibold">Recorded evaluation <span className="font-sans text-sm font-normal text-muted">training run, 8 Sep 2025</span></h3>
          <dl className="grid grid-cols-2 gap-y-6 sm:grid-cols-3 lg:grid-cols-5 lg:gap-y-0">
            {[["ETA regression", "MAE", "0.94"], ["ETA regression", "RMSE", "1.31"], ["ETA regression", "R²", "0.45"], ["Delay classifier", "Accuracy", "0.80"], ["Delay classifier", "ROC AUC", "0.91"]].map(([g, k, v]) => (
              <div key={g + k} className="border-l-2 border-line pl-4 lg:first:border-l-0 lg:first:pl-0">
                <dt className="text-sm text-muted">{g}, {k}</dt>
                <dd className="font-display text-6xl font-bold leading-tight tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 max-w-prose text-sm leading-relaxed text-muted">The model was trained on LaDe, a public last-mile delivery dataset from five Chinese cities, so Lahore predictions are illustrative. Saved experiment results from the repository's model metadata. The evaluation split, error units and baseline were not recorded, so treat these as indicative, not as a production guarantee.</p>
        </Section>

        <Section id="history" title="History" note={history.length ? `${history.length} this session` : undefined}>
          {history.length === 0 ? <p className="text-base text-muted">Predictions you run appear here, newest first.</p> : (
            <ul className="grid gap-x-10 divide-y divide-line lg:grid-cols-2 lg:divide-y-0">
              {history.map(h => (
                <li key={h.order_id} className="enter flex items-center justify-between gap-4 border-b border-line py-3">
                  <span className="min-w-0 truncate"><span className="font-semibold">{h.from} to {h.to}</span><span className="block text-sm text-muted">{h.km} km, {h.at}, order #{h.order_id}</span></span>
                  <span className="shrink-0 text-right"><span className="block font-display text-3xl font-semibold leading-none tabular-nums">{eta(h.Predicted_ETA)}</span><span className={`text-sm font-semibold ${h.Predicted_Delay ? "text-alert" : "text-sign"}`}>{h.Predicted_Delay ? "Delay likely" : "On track"}</span></span>
                </li>
              ))}
            </ul>
          )}
        </Section>

      </main>

      <dialog ref={howRef} aria-labelledby="how-title" onClick={e => e.target === e.currentTarget && howRef.current?.close()}
        className="modal m-auto w-[min(36rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-2xl border-0 bg-paper p-0 text-ink shadow-2xl">
        <div className="sign rounded-none px-7 py-6 shadow-none before:hidden">
          <div className="flex items-start justify-between gap-4">
            <h2 id="how-title" className="font-display text-4xl font-bold leading-none">How a prediction is made</h2>
            <button onClick={() => howRef.current?.close()} aria-label="Close" className="press -mr-2 -mt-1 grid size-10 place-items-center rounded-full text-white hover:bg-white/15"><X className="size-6" aria-hidden /></button>
          </div>
        </div>
        <ol className="space-y-5 px-7 py-6 text-base leading-relaxed">
          <li><b className="font-display text-xl">Inputs.</b> Route distance, live weather from Open-Meteo, traffic level, area type and time of day.</li>
          <li><b className="font-display text-xl">Models.</b> A regression model estimates the ETA and a classifier flags delay risk, served by FastAPI.</li>
          <li><b className="font-display text-xl">Caching.</b> Identical requests are answered from Redis.</li>
          <li><b className="font-display text-xl">Labels.</b> Traffic and sky labels use the same vocabulary as the training data. In that data, traffic is a time-of-day proxy (night, midday, morning rush, evening rush), not measured congestion. In this trained model traffic changes the ETA very little; route distance drives it.</li>
          <li><b className="font-display text-xl">Scope.</b> Trained on LaDe, a public last-mile delivery dataset from five Chinese cities. ETA responds to short urban routes (up to about 25 km) and flattens beyond that, so Lahore results are illustrative.</li>
          <li><b className="font-display text-xl">Output.</b> An ETA value and a yes/no delay flag. No confidence score is produced.</li>
        </ol>
      </dialog>
    </div>
  );
}
