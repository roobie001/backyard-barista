"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, Bean, Check, ChevronDown, Coffee, CupSoda, Minus, Plus, ShoppingBag, Sparkles, Timer, X, Pause, Play, RotateCcw, Flame, Mic, MicOff } from "lucide-react";

type Recommendation = {
  drinkName: string; roastOrigin: string; roastLevel: "Light" | "Medium" | "Dark"; tastingNotes: string[]; baristaPitch: string;
  brewSpecs: { grindSize: string; waterTemp: string; ratio: string; brewTimeSeconds: number };
  customOrderItem: { name: string; milk: string; sweetness: string; price: number };
};
type Product = { id: string; name: string; type: string; roast: "Light" | "Medium" | "Dark"; notes: string[]; price: number; origin: string; image: string; tint: string };
type CartItem = { id: string; name: string; price: number; milk: string; size: string; quantity: number };
type SpeechResult = { 0: { transcript: string }; isFinal: boolean };
type SpeechResultEvent = Event & { resultIndex: number; results: ArrayLike<SpeechResult> };
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
type SpeechWindow = Window & { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor };

const moods = ["Morning Focus", "Afternoon Reset", "Cozy Rainy Vibe", "Sweet Treat"];
const methods = ["Espresso", "V60 Pour-Over", "French Press", "AeroPress", "Cold Brew"];
const flavors = ["Fruity & Floral", "Chocolate & Hazelnut", "Caramel & Smooth", "Bold & Smoky"];
const products: Product[] = [
  { id: "ethiopia", name: "Ethiopian Yirgacheffe", type: "Pour-over · Single origin", roast: "Light", notes: ["Blueberry", "Jasmine", "Honey"], price: 6500, origin: "Yirgacheffe, Ethiopia", image: "photo-1442512595331-e89e73853f31", tint: "#e9d7b8" },
  { id: "cortado", name: "Honey Cinnamon Cortado", type: "Espresso · House favorite", roast: "Medium", notes: ["Wildflower honey", "Cinnamon", "Toffee"], price: 5750, origin: "Huila, Colombia", image: "photo-1570968915860-54d5c301fa9f", tint: "#d8bba0" },
  { id: "colombia", name: "Colombian Huila Espresso", type: "Espresso · Single origin", roast: "Medium", notes: ["Red apple", "Cacao", "Brown sugar"], price: 4750, origin: "Huila, Colombia", image: "photo-1510707577719-ae7c14805e3a", tint: "#c9a684" },
  { id: "coldbrew", name: "Velvet Vanilla Cold Brew", type: "Slow steep · 18 hours", roast: "Dark", notes: ["Vanilla bean", "Dark chocolate", "Cream"], price: 5500, origin: "Antioquia, Colombia", image: "photo-1461023058943-07fcbe16d735", tint: "#d4c6bd" },
  { id: "cardamom", name: "Spiced Cardamom Flat White", type: "Espresso · House favorite", roast: "Medium", notes: ["Cardamom", "Milk chocolate", "Maple"], price: 6250, origin: "Guji, Ethiopia", image: "photo-1534778101976-62847782c213", tint: "#e0cba9" },
  { id: "kenya", name: "Kenyan AA Filter", type: "Batch brew · Single origin", roast: "Light", notes: ["Blackcurrant", "Bergamot", "Cane sugar"], price: 5500, origin: "Nyeri, Kenya", image: "photo-1497515114629-f71d768fd07c", tint: "#d0c1a2" },
  { id: "mambilla", name: "Mambilla Plateau Honey Process Pour-Over", type: "Pour-over · Nigerian single origin", roast: "Light", notes: ["Golden honey", "Citrus", "Cocoa"], price: 6500, origin: "Mambilla Plateau, Nigeria", image: "photo-1442512595331-e89e73853f31", tint: "#d8c4a5" },
];
const nairaFormatter = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
const currency = (n: number) => nairaFormatter.format(n);
const formatTime = (s: number) => `${Math.floor(s / 60).toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;

export default function Home() {
  const [mood, setMood] = useState(moods[0]);
  const [brewMethod, setBrewMethod] = useState(methods[1]);
  const [flavorNote, setFlavorNote] = useState(flavors[2]);
  const [prompt, setPrompt] = useState("");
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const speechRecognition = useRef<SpeechRecognitionLike | null>(null);
  const voicePromptBase = useRef("");
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [thinking, setThinking] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [seconds, setSeconds] = useState(180);
  const [initialSeconds, setInitialSeconds] = useState(180);
  const [running, setRunning] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [activeStage, setActiveStage] = useState(0);
  const [selections, setSelections] = useState<Record<string, { milk: string; size: string }>>({});
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = useMemo(() => cart.reduce((sum, item) => sum + item.price * item.quantity, 0), [cart]);

  useEffect(() => {
    if (!running) return;
    if (seconds <= 0) { setRunning(false); return; }
    const id = window.setTimeout(() => setSeconds((value) => Math.max(value - 1, 0)), 1000);
    return () => window.clearTimeout(id);
  }, [running, seconds]);

  useEffect(() => {
    const speechWindow = window as SpeechWindow;
    setVoiceSupported(Boolean(speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition));
    return () => speechRecognition.current?.stop();
  }, []);

  function toggleVoiceInput() {
    if (listening) {
      speechRecognition.current?.stop();
      setListening(false);
      return;
    }
    const speechWindow = window as SpeechWindow;
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) return;
    const recognition = new Recognition();
    recognition.lang = "en-NG";
    recognition.continuous = true;
    recognition.interimResults = true;
    voicePromptBase.current = prompt.trim();
    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = 0; index < event.results.length; index += 1) transcript += event.results[index][0].transcript;
      const base = voicePromptBase.current;
      setPrompt(`${base}${base && transcript ? " " : ""}${transcript}`);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    speechRecognition.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }

  async function askBarista() {
    setThinking(true);
    try {
      const response = await fetch("/api/barista", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt, mood, brewMethod, flavorNote }) });
      if (!response.ok) throw new Error("Barista unavailable");
      setRecommendation(await response.json());
    } catch {
      setRecommendation({ drinkName: "Caramel Cloud", roastOrigin: "Huila, Colombia", roastLevel: "Medium", tastingNotes: ["Milk chocolate", "Toasted hazelnut", "Brown sugar"], baristaPitch: "A smooth, steady cup makes this moment feel a little more grounded. Its caramel finish is the kind of small comfort your day deserves.", brewSpecs: { grindSize: "Medium-fine", waterTemp: "94°C / 201°F", ratio: "1:16", brewTimeSeconds: 180 }, customOrderItem: { name: "Caramel Cloud", milk: "Oat milk", sweetness: "Light honey", price: 5500 } });
    } finally { setThinking(false); }
  }

  function addItem(item: Omit<CartItem, "quantity">) {
    setCart((current) => {
      const variantId = `${item.id}-${item.milk}-${item.size}`;
      const existing = current.find((entry) => entry.id === variantId);
      return existing ? current.map((entry) => entry === existing ? { ...entry, quantity: entry.quantity + 1 } : entry) : [...current, { ...item, id: variantId, quantity: 1 }];
    });
    setOrderPlaced(false);
  }
  function quantity(id: string, change: number) {
    setCart((current) => current.map((item) => item.id === id ? { ...item, quantity: item.quantity + change } : item).filter((item) => item.quantity > 0));
  }
  function openTimer() {
    const time = recommendation?.brewSpecs.brewTimeSeconds ?? 180;
    setInitialSeconds(time); setSeconds(time); setRunning(false); setTimerOpen(true);
  }
  const bloomSeconds = Math.round(initialSeconds / 6);
  const firstPourSeconds = Math.round(initialSeconds / 3);
  function orderNow() {
    setOrderPlaced(true); setActiveStage(0);
    window.setTimeout(() => setActiveStage(1), 2200);
    window.setTimeout(() => setActiveStage(2), 4400);
  }

  return (
    <main>
      <nav className="navbar">
        <a href="#home" className="brand"><span className="brand-mark"><Coffee size={18} strokeWidth={1.8} /></span><span>backyard<span className="brand-light">barista</span></span></a>
        <div className="nav-links"><a href="#concierge">The concierge</a><a href="#menu">Our menu</a><span className="live-pill"><span /> LIVE AI</span></div>
        <button className="cart-trigger" onClick={() => setCartOpen(true)} aria-label={`Open cart, ${cartCount} items`}><ShoppingBag size={18} /><span className="cart-label">Your bag</span><span className="cart-count">{cartCount}</span></button>
      </nav>

      <section id="home" className="hero-shell">
        <div className="hero-image" aria-hidden="true"><div className="hero-image-overlay" /></div>
        <div className="hero-copy"><p className="eyebrow light"><span className="eyebrow-line" /> YOUR NEIGHBORHOOD, IN A CUP</p><h1>Good coffee.<br /><em>Good company.</em></h1><p className="hero-sub">Thoughtfully sourced, slowly roasted, and made for the moments that matter.</p><a className="hero-link" href="#menu">Find your usual <ArrowDown size={15} /></a></div>
        <div className="hero-note"><span>01 / 03</span><i /><span>A little ritual, a lot of feeling.</span></div>
        <div className="hero-stamp"><Bean size={20} /><span>Roasted with<br />a little more care.</span></div>
      </section>

      <section id="concierge" className="concierge section-wrap">
        <div className="section-intro"><p className="eyebrow"><span className="eyebrow-line" /> A CUP THAT GETS YOU</p><h2>Your day has a flavor.<br /><em>Let’s find it.</em></h2><p className="intro-copy">Tell our barista what you’re feeling. We’ll find the bean, the brew, and the little details that make it yours.</p><div className="intro-decoration"><span /><Coffee size={18} /><span /></div></div>
        <div className="concierge-panel">
          <div className="panel-top"><div className="panel-icon"><Sparkles size={17} /></div><div><p className="panel-label">BACKYARD’S AI BARISTA</p><p className="panel-small">Thoughtful coffee, tuned to you.</p></div><span className="live-dot" /></div>
          <label className="prompt-label" htmlFor="vibe">WHAT’S YOUR VIBE TODAY?{listening && <span className="listening-status"><i /> Listening...</span>}</label>
          <div className={`prompt-input ${listening ? "is-listening" : ""}`}><textarea id="vibe" value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="A rainy morning in Enugu, a little focus without the jitters…" rows={2} />{voiceSupported && <button type="button" className={`mic-button ${listening ? "listening" : ""}`} onClick={toggleVoiceInput} aria-label={listening ? "Stop voice input" : "Start voice input"} title={listening ? "Stop voice input" : "Start voice input"}>{listening ? <MicOff size={15} /> : <Mic size={15} />}</button>}</div>
          <div className="selection-group"><span className="selection-label">I’M FEELING</span><div className="chip-row">{moods.map((item) => <button key={item} className={`choice-chip ${mood === item ? "selected" : ""}`} onClick={() => setMood(item)}>{item}</button>)}</div></div>
          <div className="selection-group"><span className="selection-label">BREW IT AS</span><div className="chip-row">{methods.map((item) => <button key={item} className={`choice-chip ${brewMethod === item ? "selected" : ""}`} onClick={() => setBrewMethod(item)}>{item}</button>)}</div></div>
          <div className="selection-group"><span className="selection-label">I’M IN THE MOOD FOR</span><div className="chip-row">{flavors.map((item) => <button key={item} className={`choice-chip ${flavorNote === item ? "selected" : ""}`} onClick={() => setFlavorNote(item)}>{item}</button>)}</div></div>
          <button className="ask-button" onClick={askBarista} disabled={thinking}>{thinking ? <><span className="button-spinner" /> Finding your cup…</> : <>Ask your barista <ArrowRight size={17} /></>}</button>
          <p className="ai-note"><Sparkles size={12} /> A thoughtful recommendation, just for you.</p>
        </div>
        <div className="recommendation-area">
          {thinking ? <div className="recommendation-card loading-card"><span className="skeleton eyebrow-skeleton" /><span className="skeleton title-skeleton" /><span className="skeleton line-skeleton" /><span className="skeleton line-skeleton short" /><span className="skeleton specs-skeleton" /></div> : recommendation ? <article className="recommendation-card"><div className="recommendation-top"><span className="recommendation-kicker"><Sparkles size={13} /> MADE FOR YOUR MOMENT</span><span className={`roast-badge ${recommendation.roastLevel.toLowerCase()}`}>{recommendation.roastLevel} roast</span></div><h3>{recommendation.drinkName}</h3><p className="origin-line"><Bean size={14} /> {recommendation.roastOrigin}</p><p className="pitch">“{recommendation.baristaPitch}”</p><div className="tasting-notes">{recommendation.tastingNotes.map((note) => <span key={note}>{note}</span>)}</div><div className="spec-grid"><div><span>GRIND</span><strong>{recommendation.brewSpecs.grindSize}</strong></div><div><span>WATER</span><strong>{recommendation.brewSpecs.waterTemp}</strong></div><div><span>RATIO</span><strong>{recommendation.brewSpecs.ratio}</strong></div><div><span>BREW TIME</span><strong>{formatTime(recommendation.brewSpecs.brewTimeSeconds)}</strong></div></div><div className="recommendation-actions"><button className="order-custom" onClick={() => { addItem({ id: `custom-${recommendation.drinkName}`, name: `${recommendation.drinkName} · ${recommendation.customOrderItem.milk}`, price: recommendation.customOrderItem.price, milk: recommendation.customOrderItem.milk, size: "8 oz" }); setCartOpen(true); }}>Add your custom brew <span>{currency(recommendation.customOrderItem.price)}</span></button><button className="timer-button" onClick={openTimer}><Timer size={16} /> Brew it at home</button></div></article> : <div className="recommendation-empty"><div className="empty-cup"><CupSoda size={31} strokeWidth={1.3} /></div><p className="empty-label">YOUR NEXT FAVORITE</p><h3>A good cup<br />is just a question away.</h3><p>Choose a mood, pick a brew, and meet your new favorite.</p><span className="empty-arrow"><ArrowDown size={16} /> START WITH YOUR VIBE</span></div>}
        </div>
        <div className="concierge-footnote"><span>01</span><i /> GOOD THINGS TAKE A LITTLE ATTENTION.</div>
      </section>

      <section id="menu" className="menu-section"><div className="section-wrap menu-wrap"><div className="menu-heading"><div><p className="eyebrow"><span className="eyebrow-line" /> FROM OUR LITTLE ROASTERY</p><h2>A few very <em>good things.</em></h2></div><a className="menu-aside" href="#menu">Sourced with care.<br />Made fresh, always. <ArrowUpRight size={16} /></a></div><div className="menu-grid">{products.map((product, index) => { const selection = selections[product.id] ?? { milk: "Oat", size: "8 oz" }; const selectedPrice = product.price + (selection.size === "16 oz" ? 1500 : selection.size === "12 oz" ? 750 : 0); return <article className="product-card" key={product.id}><div className="product-image" style={{ backgroundColor: product.tint, backgroundImage: `linear-gradient(180deg, transparent 48%, rgba(20,14,11,.33)), url(https://images.unsplash.com/${product.image}?auto=format&fit=crop&w=760&q=82)` }}><span className="product-number">0{index + 1}</span><span className={`roast-badge ${product.roast.toLowerCase()}`}>{product.roast} roast</span><span className="origin-tag"><Bean size={11} /> {product.origin}</span></div><div className="product-body"><p className="product-type">{product.type}</p><h3>{product.name}</h3><div className="product-notes">{product.notes.map((note) => <span key={note}>{note}</span>)}</div><div className="product-options"><label><span>MILK</span><select value={selection.milk} onChange={(event) => setSelections((state) => ({ ...state, [product.id]: { ...selection, milk: event.target.value } }))}><option>Oat</option><option>Whole</option><option>Almond</option><option>None</option></select><ChevronDown size={12} /></label><label><span>SIZE</span><select value={selection.size} onChange={(event) => setSelections((state) => ({ ...state, [product.id]: { ...selection, size: event.target.value } }))}><option>8 oz</option><option>12 oz</option><option>16 oz</option></select><ChevronDown size={12} /></label></div><button className="product-order" onClick={() => addItem({ id: product.id, name: product.name, price: selectedPrice, milk: selection.milk, size: selection.size })}><span>Add to order</span><span>{currency(selectedPrice)} <Plus size={14} /></span></button></div></article>; })}</div><div className="menu-footer"><span>SMALL BATCHES. BIG HEART.</span><div /><span>ROASTED FRESH, EVERY WEEK</span></div></div></section>

      <section className="closing-note"><p className="eyebrow light"><span className="eyebrow-line" /> THERE’S ALWAYS ROOM FOR ONE MORE CUP</p><h2>Make a little<br /><em>time for good.</em></h2><a href="#concierge" className="closing-link">Find your cup <ArrowRight size={16} /></a><span className="closing-bean"><Bean size={66} strokeWidth={0.7} /></span></section>
      <footer><a href="#home" className="brand footer-brand"><span className="brand-mark"><Coffee size={16} /></span>backyard<span className="brand-light">barista</span></a><span>GOOD COFFEE, GOOD COMPANY.</span><a href="#concierge">Made for your moment <ArrowUpRight size={13} /></a></footer>

      {cartOpen && <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCartOpen(false); }}><aside className="cart-drawer" aria-label="Your order"><div className="drawer-head"><div><span className="drawer-kicker">BACKYARD BARISTA</span><h2>Your little <em>order.</em></h2></div><button className="icon-button" onClick={() => setCartOpen(false)} aria-label="Close cart"><X size={19} /></button></div>{orderPlaced ? <div className="order-tracker"><span className="tracker-label"><span className="live-dot" /> YOUR ORDER IS IN GOOD HANDS</span><h3>We’re making<br /><em>something lovely.</em></h3><div className="tracker-line">{["Grinding single-origin beans", "Brewing & extracting", "Ready at the bar"].map((stage, index) => <div key={stage} className={`tracker-stage ${index <= activeStage ? "active" : ""}`}><span className="stage-marker">{index < activeStage ? <Check size={13} /> : <span>{index + 1}</span>}</span><span>{stage}</span><small>{index < activeStage ? "DONE" : index === activeStage ? "IN PROGRESS" : "UP NEXT"}</small></div>)}</div><button className="continue-button" onClick={() => { setOrderPlaced(false); setCart([]); setCartOpen(false); }}>Lovely, thank you <ArrowRight size={16} /></button></div> : <><div className="drawer-items">{cart.length === 0 ? <div className="cart-empty"><ShoppingBag size={25} /><p>Your bag’s taking a little breather.</p><span>Find something good on the menu.</span></div> : cart.map((item) => <div className="cart-item" key={item.id}><div className="cart-item-icon"><Coffee size={17} /></div><div className="cart-item-info"><h3>{item.name}</h3><p>{item.size} · {item.milk} milk</p><div className="quantity-stepper"><button onClick={() => quantity(item.id, -1)} aria-label="Decrease quantity"><Minus size={12} /></button><span>{item.quantity}</span><button onClick={() => quantity(item.id, 1)} aria-label="Increase quantity"><Plus size={12} /></button></div></div><span className="cart-item-price">{currency(item.price * item.quantity)}</span></div>)}</div><div className="drawer-summary"><div className="subtotal-line"><span>Subtotal</span><strong>{currency(subtotal)}</strong></div><p>Made fresh, just for you. A little bit of lovely.</p><button className="place-order" onClick={orderNow} disabled={cart.length === 0}>Place your order <ArrowRight size={17} /></button><span className="payment-note"><Check size={12} /> EASY DOES IT. PAY AT THE BAR.</span></div></>}</aside></div>}

      {timerOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setTimerOpen(false); setRunning(false); } }}><section className="timer-modal" aria-label="Guided brew timer"><button className="icon-button timer-close" onClick={() => { setTimerOpen(false); setRunning(false); }} aria-label="Close timer"><X size={18} /></button><span className="drawer-kicker">YOUR LITTLE BREW RITUAL</span><h2>Take your <em>time.</em></h2><p className="timer-subtitle">{recommendation?.drinkName ?? "A lovely slow brew"} · {recommendation?.brewSpecs.grindSize ?? "Medium"} grind</p><div className="timer-dial"><div className="dial-inner"><Timer size={17} /><span>{formatTime(seconds)}</span><small>{running ? "BREWING" : seconds === 0 ? "READY TO SIP" : "TIME TO BREW"}</small></div></div><div className="timer-controls"><button className="timer-control primary" onClick={() => { if (seconds === 0) setSeconds(initialSeconds); setRunning((value) => !value); }}>{running ? <><Pause size={15} /> Pause</> : <><Play size={15} /> {seconds === 0 ? "Brew again" : "Start brewing"}</>}</button><button className="timer-control secondary" onClick={() => { setRunning(false); setSeconds(initialSeconds); }}><RotateCcw size={14} /> Reset</button></div><div className="brew-steps">{[{ title: "Bloom", note: "Pour a little water. Let the grounds wake up.", time: bloomSeconds }, { title: "First pour", note: "Pour slowly in easy, even circles.", time: firstPourSeconds }, { title: "Drawdown", note: "Let it settle. Your good cup is nearly here.", time: initialSeconds - bloomSeconds - firstPourSeconds }].map((step, index) => { const elapsed = initialSeconds - seconds; const start = index === 0 ? 0 : index === 1 ? bloomSeconds : bloomSeconds + firstPourSeconds; const active = elapsed >= start && elapsed < start + step.time; return <div key={step.title} className={active ? "step-current" : ""}><span>0{index + 1}</span><p><strong>{step.title}</strong><small>{step.note}</small></p><em>{formatTime(step.time)}</em></div>; })}</div><p className="timer-footer"><Flame size={13} /> Water at {recommendation?.brewSpecs.waterTemp ?? "94°C / 201°F"} · Ratio {recommendation?.brewSpecs.ratio ?? "1:16"}</p></section></div>}
    </main>
  );
}
