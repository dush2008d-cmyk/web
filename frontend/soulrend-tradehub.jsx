import { useState, useEffect, useRef, useCallback } from "react";
import { io } from "socket.io-client";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";
const ACCESS_TOKEN_KEY = "soulrend_access_token";

function getStoredAccessToken() {
  return typeof window !== "undefined" ? localStorage.getItem(ACCESS_TOKEN_KEY) : null;
}
function setStoredAccessToken(token) {
  if (typeof window !== "undefined" && token) {
    localStorage.setItem(ACCESS_TOKEN_KEY, token);
  }
}
function clearStoredAccessToken() {
  if (typeof window !== "undefined") {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
  }
}

async function tryRefreshToken() {
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceFingerprint: "web-client" })
    });

    if (!res.ok) {
      clearStoredAccessToken();
      return false;
    }

    const data = await res.json();
    if (data.accessToken) {
      setStoredAccessToken(data.accessToken);
      return true;
    }
  } catch (err) {
    console.error("Refresh failed", err);
  }
  clearStoredAccessToken();
  return false;
}

async function apiFetch(path, options = {}) {
  const token = getStoredAccessToken();
  const { _retry, ...fetchOptions } = options;
  const headers = {
    "Content-Type": "application/json",
    ...(fetchOptions.headers || {})
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...fetchOptions,
    headers
  });

  if (res.status === 401 && !_retry && path !== "/auth/refresh" && path !== "/auth/login") {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      return apiFetch(path, { ...options, _retry: true });
    }
  }

  return res;
}

async function fetchJson(path, options = {}) {
  const res = await apiFetch(path, options);
  if (!res.ok) {
    const errorPayload = await res.json().catch(() => ({}));
    throw new Error(errorPayload.error || `Request failed: ${res.status}`);
  }
  return res.json();
}

const FONTS = `
@import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@400;500;600;700&family=Exo+2:wght@300;400;500;600;700&family=Space+Mono:wght@400;700&display=swap');
`;

const CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --bg0: #06080f;
    --bg1: #0c1020;
    --bg2: #111827;
    --bg3: #1a2235;
    --bg4: #1f2a40;
    --surface: rgba(255,255,255,0.04);
    --surfaceHover: rgba(255,255,255,0.07);
    --border: rgba(255,255,255,0.08);
    --borderHover: rgba(255,255,255,0.15);
    --accent: #00d4ff;
    --accentDim: rgba(0,212,255,0.15);
    --accentGlow: rgba(0,212,255,0.3);
    --gold: #f5c542;
    --goldDim: rgba(245,197,66,0.15);
    --green: #22c55e;
    --greenDim: rgba(34,197,94,0.15);
    --red: #ef4444;
    --redDim: rgba(239,68,68,0.15);
    --purple: #a855f7;
    --purpleDim: rgba(168,85,247,0.15);
    --orange: #f97316;
    --pink: #ec4899;
    --text0: #f0f4ff;
    --text1: #8899bb;
    --text2: #4a5568;
    --font-head: 'Rajdhani', sans-serif;
    --font-body: 'Exo 2', sans-serif;
    --font-mono: 'Space Mono', monospace;
    --r: 8px;
    --r2: 12px;
    --r3: 16px;
  }
  body { background: var(--bg0); color: var(--text0); font-family: var(--font-body); }
  
  /* RARITY COLORS */
  .rar-common { color: #9ca3af; }
  .rar-uncommon { color: #22c55e; }
  .rar-rare { color: #3b82f6; }
  .rar-epic { color: #a855f7; }
  .rar-legendary { color: #f5c542; }
  .rar-divine { color: #00d4ff; }
  .rar-mythic { color: #ef4444; }
  
  .bg-rar-common { background: rgba(156,163,175,0.1); border-color: rgba(156,163,175,0.3); }
  .bg-rar-uncommon { background: rgba(34,197,94,0.1); border-color: rgba(34,197,94,0.3); }
  .bg-rar-rare { background: rgba(59,130,246,0.1); border-color: rgba(59,130,246,0.3); }
  .bg-rar-epic { background: rgba(168,85,247,0.1); border-color: rgba(168,85,247,0.3); }
  .bg-rar-legendary { background: rgba(245,197,66,0.1); border-color: rgba(245,197,66,0.4); }
  .bg-rar-divine { background: rgba(0,212,255,0.1); border-color: rgba(0,212,255,0.4); }
  .bg-rar-mythic { background: rgba(239,68,68,0.1); border-color: rgba(239,68,68,0.3); }
  
  /* SCROLLBAR */
  ::-webkit-scrollbar { width: 4px; height: 4px; }
  ::-webkit-scrollbar-track { background: var(--bg1); }
  ::-webkit-scrollbar-thumb { background: var(--bg4); border-radius: 2px; }
  
  /* ANIMATIONS */
  @keyframes fadeIn { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
  @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:0.5; } }
  @keyframes shimmer { from { background-position: -200% 0; } to { background-position: 200% 0; } }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes glow { 0%,100% { box-shadow: 0 0 8px var(--accentGlow); } 50% { box-shadow: 0 0 20px var(--accentGlow), 0 0 40px rgba(0,212,255,0.1); } }
  @keyframes ticker { from { transform: translateX(100%); } to { transform: translateX(-100%); } }
  @keyframes liveDot { 0%,100% { opacity:1; transform:scale(1); } 50% { opacity:0.4; transform:scale(0.8); } }
  
  .fade-in { animation: fadeIn 0.3s ease forwards; }
  .live-dot { width:8px; height:8px; border-radius:50%; background:var(--green); animation: liveDot 1.5s ease infinite; }
`;

// ===== CONSTANTS =====
const RARITIES = ["Common","Uncommon","Rare","Epic","Legendary","Divine","Mythic"];
const RARITY_MULT = { Common:1, Uncommon:2.5, Rare:6, Epic:15, Legendary:40, Divine:120, Mythic:400 };

const BLOCKED_PATTERNS = [/\d{10,}/, /upi|paypal|venmo|cashapp/i, /discord\.gg|t\.me|@\w+#\d{4}/i, /https?:\/\//i, /qr\s*code/i, /whatsapp/i];

function moderateMsg(msg) {
  for (const p of BLOCKED_PATTERNS) if (p.test(msg)) return false;
  return true;
}

function fmtVal(v) {
  if (v >= 1000000) return (v / 1000000).toFixed(1) + "M";
  if (v >= 1000) return (v / 1000).toFixed(1) + "K";
  return v;
}

function getItemValue(item) {
  if (!item) return 0;
  return item.value || item.baseValue || 0;
}

function rarColor(r) { return String(r||"").toLowerCase(); }

function formatDate(value) {
  if (!value) return "Unknown";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// ===== MINI SPARKLINE =====
function Sparkline({ trend, width=80, height=32 }) {
  const pts = Array.from({length:10},(_,i)=>{
    const base = 50 + (Math.random()-0.5)*20;
    return base + (trend > 0 ? i*2 : -i*1.5) + (Math.random()-0.5)*8;
  });
  const min=Math.min(...pts), max=Math.max(...pts), range=max-min||1;
  const coords = pts.map((p,i)=>`${(i/(pts.length-1))*width},${height-((p-min)/range)*height}`).join(" ");
  const color = trend >= 0 ? "#22c55e" : "#ef4444";
  return (
    <svg width={width} height={height} style={{overflow:"visible"}}>
      <polyline points={coords} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round"/>
    </svg>
  );
}

// ===== RARITY BADGE =====
function RarBadge({rarity}) {
  return (
    <span style={{fontSize:11,fontWeight:700,padding:"2px 7px",borderRadius:4,border:"1px solid",letterSpacing:1,textTransform:"uppercase",fontFamily:"var(--font-mono)"}} className={`bg-rar-${rarColor(rarity)} rar-${rarColor(rarity)}`}>
      {rarity}
    </span>
  );
}

// ===== TRUST SCORE =====
function TrustBadge({score}) {
  const color = score>=90?"var(--green)":score>=70?"var(--gold)":"var(--red)";
  return <span style={{color,fontWeight:700,fontSize:13,fontFamily:"var(--font-mono)"}}>{score}%</span>;
}

// ===== ITEM CARD =====
function ItemCard({ item, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <div onClick={()=>onClick(item)} onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}
      className={`bg-rar-${rarColor(item.rarity)}`}
      style={{
        border:"1px solid",
        borderRadius:8,
        padding:"16px",
        cursor:"pointer",
        transition:"all 0.2s",
        transform: hov?"translateY(-3px)":"none",
        background: hov?"rgba(255,255,255,0.06)":undefined,
        position:"relative",
        overflow:"hidden",
      }}>
      <div style={{position:"absolute",top:10,right:10}}><RarBadge rarity={item.rarity}/></div>
      <div style={{fontSize:42,marginBottom:10}}>{item.icon}</div>
      <div style={{fontFamily:"var(--font-head)",fontSize:17,fontWeight:700,marginBottom:4,paddingRight:60}}>{item.name}</div>
      <div style={{fontSize:12,color:"var(--text1)",marginBottom:12}}>{item.desc}</div>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
        <div>
          <div style={{fontSize:11,color:"var(--text1)",marginBottom:2}}>VALUE</div>
          <div style={{fontFamily:"var(--font-mono)",fontSize:18,fontWeight:700,color:"var(--gold)"}}>{fmtVal(getItemValue(item))} 💎</div>
        </div>
        <Sparkline trend={item.trend}/>
      </div>
      <div style={{display:"flex",gap:12,fontSize:12,color:"var(--text1)"}}>
        <span>👥 {item.owners} owners</span>
        <span>📦 {item.copies} copies</span>
        <span style={{color:item.trend>=0?"var(--green)":"var(--red)"}}>
          {item.trend>=0?"↑":"↓"}{Math.abs(item.trend)}%
        </span>
      </div>
      <div style={{marginTop:8,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span style={{fontSize:11,color:"var(--text2)"}}>Demand</span>
        <div style={{flex:1,marginLeft:8,height:3,background:"var(--bg4)",borderRadius:2,overflow:"hidden"}}>
          <div style={{height:"100%",width:item.demand+"%",background:`hsl(${item.demand*1.2},80%,50%)`,borderRadius:2}}/>
        </div>
        <span style={{fontSize:11,marginLeft:6,fontFamily:"var(--font-mono)",color:"var(--text1)"}}>{item.demand}</span>
      </div>
    </div>
  );
}

// ===== NAV =====
function Nav({ page, setPage, notifCount, user, onLogout }) {
  const links = [
    {id:"home",label:"Home",icon:"🏠"},
    {id:"market",label:"Market",icon:"🏪"},
    {id:"listings",label:"Listings",icon:"📋"},
    {id:"offers",label:"Offers",icon:"🤝"},
    {id:"profile",label:"Profile",icon:"👤"},
    ...(user && ["ADMIN","OWNER"].includes(user.role) ? [{id:"admin",label:"Admin",icon:"🛡️"}] : []),
  ];
  return (
    <nav style={{
      position:"sticky",top:0,zIndex:100,
      background:"rgba(6,8,15,0.92)",
      backdropFilter:"blur(20px)",
      borderBottom:"1px solid var(--border)",
      padding:"0 24px",
      display:"flex",alignItems:"center",gap:0,
      height:56,
    }}>
      <div style={{fontFamily:"var(--font-head)",fontSize:22,fontWeight:700,color:"var(--accent)",marginRight:32,letterSpacing:1,display:"flex",alignItems:"center",gap:8}}>
        <span style={{fontSize:20}}>⚡</span> SoulRend TradeHub
      </div>
      <div style={{display:"flex",gap:4,flex:1}}>
        {links.map(l=>(
          <button key={l.id} onClick={()=>setPage(l.id)} style={{
            background: page===l.id?"var(--accentDim)":"transparent",
            border:"none",color: page===l.id?"var(--accent)":"var(--text1)",
            padding:"6px 14px",borderRadius:6,cursor:"pointer",fontSize:14,fontFamily:"var(--font-body)",
            fontWeight: page===l.id?600:400,transition:"all 0.15s",display:"flex",alignItems:"center",gap:6,
          }}>
            <span style={{fontSize:14}}>{l.icon}</span>{l.label}
          </button>
        ))}
      </div>
      <div style={{display:"flex",alignItems:"center",gap:12}}>
        <div style={{position:"relative"}}>
          <button onClick={() => setPage("notifications")} style={{background:"var(--surface)",border:"1px solid var(--border)",color:"var(--text0)",padding:"6px 10px",borderRadius:6,cursor:"pointer",fontSize:18}}>
            🔔
          </button>
          {notifCount>0&&<span style={{position:"absolute",top:-4,right:-4,background:"var(--red)",color:"#fff",fontSize:10,fontWeight:700,width:16,height:16,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center"}}>{notifCount}</span>}
        </div>
        {user ? (
          <>
            <div style={{display:"flex",alignItems:"center",gap:8,background:"var(--surface)",border:"1px solid var(--border)",padding:"6px 12px",borderRadius:8,cursor:"pointer"}}>
              <span style={{fontSize:18}}>{user.avatar || "👤"}</span>
              <div>
                <div style={{fontSize:13,fontWeight:600}}>{user.username}</div>
                <div style={{fontSize:11,color:"var(--green)"}}>● Online</div>
              </div>
            </div>
            <button onClick={onLogout} style={{background:"transparent",border:"1px solid var(--border)",color:"var(--text1)",padding:"6px 12px",borderRadius:8,cursor:"pointer",fontSize:13}}>
              Logout
            </button>
          </>
        ) : (
          <button onClick={() => setPage("login")} style={{background:"var(--surface)",border:"1px solid var(--border)",color:"var(--text0)",padding:"6px 12px",borderRadius:8,cursor:"pointer",fontSize:13}}>
            Sign In
          </button>
        )}
      </div>
    </nav>
  );
}

// ===== TICKER =====
function LiveTicker({ recentTrades }) {
  const trades = recentTrades && recentTrades.length > 0 ? recentTrades.map(t => ({
    a: t.userA?.username || "Player",
    b: t.userB?.username || "Player",
    itemA: t.offer?.listing?.item?.name || "Item",
    itemB: "Items",
    diff: "Fair",
    time: "Recently"
  })) : [{ a:"System", b:"Market", itemA:"Platform", itemB:"Live", diff:"Fair", time:"Now" }];

  return (
    <div style={{background:"var(--bg1)",borderBottom:"1px solid var(--border)",padding:"6px 0",overflow:"hidden",position:"relative"}}>
      <div style={{display:"flex",gap:0,animation:"ticker 30s linear infinite",whiteSpace:"nowrap"}}>
        {[...trades,...trades,...trades].map((t,i)=>(
          <span key={i} style={{fontSize:12,color:"var(--text1)",padding:"0 32px",borderRight:"1px solid var(--border)",display:"inline-flex",alignItems:"center",gap:8}}>
            <span className="live-dot" style={{width:5,height:5}}/>
            <span style={{color:"var(--text0)",fontWeight:600}}>{t.a}</span>
            <span>traded</span>
            <span style={{color:"var(--gold)"}}>{t.itemA}</span>
            <span>→</span>
            <span style={{color:"var(--accent)"}}>{t.itemB}</span>
            <span style={{color:t.diff==="Fair"?"var(--green)":t.diff.startsWith("+")?"var(--green)":"var(--red)"}}>({t.diff})</span>
            <span style={{color:"var(--text2)"}}>{t.time}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

// ===== HOME PAGE =====
function HomePage({ setPage, setSelectedItem, items, stats, recentTrades }) {
  const availableItems = items || [];
  const topItems = [...availableItems].sort((a,b)=>getItemValue(b)-getItemValue(a)).slice(0,6);
  const tradesList = recentTrades && recentTrades.length > 0 ? recentTrades.map(t => ({
    a: t.userA?.username || "Player",
    b: t.userB?.username || "Player",
    itemA: t.offer?.listing?.item?.name || "Item",
    itemB: "Trade",
    diff: "Fair",
    time: formatDate(t.createdAt)
  })) : [];
  return (
    <div style={{maxWidth:1200,margin:"0 auto",padding:"32px 24px",animation:"fadeIn 0.3s ease"}}>
      {/* HERO */}
      <div style={{textAlign:"center",marginBottom:48,padding:"48px 24px",position:"relative"}}>
        <div style={{position:"absolute",inset:0,background:"radial-gradient(ellipse at center, rgba(0,212,255,0.06) 0%, transparent 70%)",pointerEvents:"none"}}/>
        <div style={{fontSize:12,letterSpacing:4,color:"var(--accent)",fontFamily:"var(--font-mono)",marginBottom:12,textTransform:"uppercase"}}>Roblox Item Trading Platform</div>
        <h1 style={{fontFamily:"var(--font-head)",fontSize:52,fontWeight:700,lineHeight:1.1,marginBottom:16,letterSpacing:1}}>
          Trade Smarter.<br/><span style={{color:"var(--accent)"}}>Trade Safer.</span>
        </h1>
        <p style={{color:"var(--text1)",fontSize:16,maxWidth:520,margin:"0 auto 32px",lineHeight:1.7}}>
          The most secure marketplace for Roblox items. Automated values, structured offers, zero scams.
        </p>
        <div style={{display:"flex",gap:12,justifyContent:"center",flexWrap:"wrap"}}>
          <button onClick={()=>setPage("market")} style={{
            background:"var(--accent)",color:"var(--bg0)",border:"none",padding:"12px 28px",
            borderRadius:8,fontWeight:700,fontSize:15,cursor:"pointer",fontFamily:"var(--font-head)",
            letterSpacing:0.5,
          }}>Browse Market →</button>
          <button onClick={()=>setPage("listings")} style={{
            background:"transparent",color:"var(--accent)",border:"1px solid var(--accent)",padding:"12px 28px",
            borderRadius:8,fontWeight:600,fontSize:15,cursor:"pointer",
          }}>Create Listing</button>
        </div>
      </div>

      {/* STATS */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:16,marginBottom:48}}>
        {[
          {label:"Active Listings",value:stats.activeListings || "0",icon:"📋",color:"var(--accent)"},
          {label:"Completed Trades",value:stats.completedTrades || "0",icon:"🤝",color:"var(--green)"},
          {label:"Items Tracked",value:stats.totalItems || "0",icon:"💎",color:"var(--gold)"},
          {label:"Registered Users",value:stats.totalUsers || "0",icon:"🛡️",color:"var(--purple)"},
        ].map(s=>(
          <div key={s.label} style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:"20px 24px"}}>
            <div style={{fontSize:24,marginBottom:8}}>{s.icon}</div>
            <div style={{fontFamily:"var(--font-mono)",fontSize:26,fontWeight:700,color:s.color,marginBottom:4}}>{s.value}</div>
            <div style={{fontSize:13,color:"var(--text1)"}}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* TOP ITEMS */}
      <div style={{marginBottom:48}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:20}}>
          <h2 style={{fontFamily:"var(--font-head)",fontSize:24,fontWeight:700}}>🔥 Top Valued Items</h2>
          <button onClick={()=>setPage("market")} style={{background:"transparent",border:"1px solid var(--border)",color:"var(--text1)",padding:"6px 14px",borderRadius:6,cursor:"pointer",fontSize:13}}>View All →</button>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:16}}>
          {topItems.map(item=>(
            <ItemCard key={item.id} item={item} onClick={i=>{setSelectedItem(i);setPage("item");}}/>
          ))}
        </div>
      </div>

      {/* LIVE FEED + HOW IT WORKS */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:24}}>
        <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:24}}>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:16}}>
            <div className="live-dot"/>
            <h3 style={{fontFamily:"var(--font-head)",fontSize:18,fontWeight:600}}>Live Trade Feed</h3>
          </div>
          {tradesList.length === 0 && <div style={{color:"var(--text2)",fontSize:13}}>No recent trades</div>}
          {tradesList.slice(0, 5).map((t,i)=>(
            <div key={i} style={{padding:"10px 0",borderBottom:"1px solid var(--border)",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <div style={{fontSize:13,marginBottom:3}}>
                  <span style={{color:"var(--accent)",fontWeight:600}}>{t.a}</span>
                  <span style={{color:"var(--text2)"}}> ↔ </span>
                  <span style={{color:"var(--text0)",fontWeight:500}}>{t.b}</span>
                </div>
                <div style={{fontSize:12,color:"var(--text1)"}}>{t.itemA} ⟷ {t.itemB}</div>
              </div>
              <div style={{textAlign:"right"}}>
                <div style={{fontSize:12,fontWeight:700,color:t.diff==="Fair"?"var(--green)":t.diff.startsWith("+")?".var(--green)":"var(--red)"}}>{t.diff}</div>
                <div style={{fontSize:11,color:"var(--text2)"}}>{t.time}</div>
              </div>
            </div>
          ))}
        </div>

        <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:24}}>
          <h3 style={{fontFamily:"var(--font-head)",fontSize:18,fontWeight:600,marginBottom:16}}>⚡ How It Works</h3>
          {[
            {n:1,title:"Browse & Find Items",desc:"Search our full item database with real-time values"},
            {n:2,title:"Create a Listing",desc:"List what you have and what you want in return"},
            {n:3,title:"Send Structured Offers",desc:"Use our button-based offer system — no freeform deals"},
            {n:4,title:"Trade In-Game",desc:"Receive a Trade ID and coordinate inside Roblox"},
          ].map(s=>(
            <div key={s.n} style={{display:"flex",gap:14,padding:"10px 0",borderBottom:"1px solid var(--border)"}}>
              <div style={{width:28,height:28,borderRadius:"50%",background:"var(--accentDim)",border:"1px solid var(--accent)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:700,color:"var(--accent)",flexShrink:0}}>{s.n}</div>
              <div>
                <div style={{fontSize:14,fontWeight:600,marginBottom:2}}>{s.title}</div>
                <div style={{fontSize:12,color:"var(--text1)"}}>{s.desc}</div>
              </div>
            </div>
          ))}
          <div style={{marginTop:16,padding:12,background:"rgba(239,68,68,0.08)",border:"1px solid rgba(239,68,68,0.2)",borderRadius:8}}>
            <div style={{fontSize:12,color:"#ef4444",fontWeight:600,marginBottom:4}}>⚠️ Anti-Scam Protection</div>
            <div style={{fontSize:11,color:"var(--text1)"}}>All conversations are monitored. Real-money trading is strictly prohibited and results in permanent ban.</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ===== MARKET PAGE =====
function MarketPage({ setPage, setSelectedItem, items }) {
  const [search, setSearch] = useState("");
  const [rarity, setRarity] = useState("All");
  const [sort, setSort] = useState("value");
  const [dir, setDir] = useState(-1);
  const availableItems = items || [];

  const filtered = availableItems
    .filter(i=> (!search || i.name.toLowerCase().includes(search.toLowerCase())) && (rarity==="All" || i.rarity===rarity))
    .sort((a,b)=> dir*(sort==="value"?(getItemValue(a)-getItemValue(b)):sort==="demand"?(a.demand-b.demand):sort==="trend"?(a.trend-b.trend):(a.name.localeCompare(b.name))));

  return (
    <div style={{maxWidth:1200,margin:"0 auto",padding:"32px 24px",animation:"fadeIn 0.3s ease"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:24}}>
        <h1 style={{fontFamily:"var(--font-head)",fontSize:28,fontWeight:700}}>🏪 Marketplace</h1>
        <div style={{display:"flex",alignItems:"center",gap:8,fontSize:13,color:"var(--text1)"}}>
          <div className="live-dot"/><span>Live values</span>
        </div>
      </div>

      {/* FILTERS */}
      <div style={{display:"flex",gap:12,marginBottom:24,flexWrap:"wrap"}}>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="🔍 Search items..."
          style={{flex:1,minWidth:200,background:"var(--bg2)",border:"1px solid var(--border)",color:"var(--text0)",padding:"9px 14px",borderRadius:8,fontSize:14,outline:"none",fontFamily:"var(--font-body)"}}/>
        <select value={rarity} onChange={e=>setRarity(e.target.value)}
          style={{background:"var(--bg2)",border:"1px solid var(--border)",color:"var(--text0)",padding:"9px 14px",borderRadius:8,fontSize:14,cursor:"pointer"}}>
          <option>All</option>
          {RARITIES.map(r=><option key={r}>{r}</option>)}
        </select>
        <select value={sort} onChange={e=>setSort(e.target.value)}
          style={{background:"var(--bg2)",border:"1px solid var(--border)",color:"var(--text0)",padding:"9px 14px",borderRadius:8,fontSize:14,cursor:"pointer"}}>
          <option value="value">Sort: Value</option>
          <option value="demand">Sort: Demand</option>
          <option value="trend">Sort: Trend</option>
          <option value="name">Sort: Name</option>
        </select>
        <button onClick={()=>setDir(d=>-d)} style={{background:"var(--bg2)",border:"1px solid var(--border)",color:"var(--text1)",padding:"9px 12px",borderRadius:8,cursor:"pointer",fontSize:16}}>
          {dir>0?"↑":"↓"}
        </button>
      </div>

      {/* RARITY FILTER PILLS */}
      <div style={{display:"flex",gap:8,marginBottom:24,flexWrap:"wrap"}}>
        {["All",...RARITIES].map(r=>(
          <button key={r} onClick={()=>setRarity(r)}
            className={r!=="All"?`bg-rar-${rarColor(r)}`:""}
            style={{
              border: r==="All"?"1px solid var(--border)":"1px solid",
              background: rarity===r?(r==="All"?"var(--accentDim)":undefined):"transparent",
              color: rarity===r?(r==="All"?"var(--accent)":undefined):"var(--text1)",
              padding:"4px 12px",borderRadius:20,fontSize:12,cursor:"pointer",
              fontWeight: rarity===r?700:400,transition:"all 0.15s",
            }}>
            {r}
          </button>
        ))}
      </div>

      {/* RESULTS COUNT */}
      <div style={{fontSize:13,color:"var(--text2)",marginBottom:16}}>Showing {filtered.length} items</div>

      {/* GRID */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:16}}>
        {filtered.map(item=>(
          <ItemCard key={item.id} item={item} onClick={i=>{setSelectedItem(i);setPage("item");}}/>
        ))}
      </div>
    </div>
  );
}

// ===== ITEM DETAIL PAGE =====
function ItemDetailPage({ item, setPage, items, listings, recentTrades, setSelectedItem }) {
  const [tab, setTab] = useState("overview");
  const availableItems = items || [];
  const related = availableItems.filter(i=>i.rarity===item.rarity && i.id!==item.id).slice(0,3);
  const itemListings = (listings || []).filter(l=>l.itemId===item.id);

  if(!item) return <div style={{padding:40,textAlign:"center",color:"var(--text1)"}}>No item selected.</div>;

  const value = getItemValue(item);
  const valuePts = Array.from({length:30},(_,i)=>{
    const base = value;
    const noise = (Math.random()-0.5)*base*0.1;
    const trend = (i/29)*item.trend*base*0.003;
    return Math.round(base + noise + trend - item.trend*base*0.003*15);
  });
  const minV=Math.min(...valuePts), maxV=Math.max(...valuePts), rangeV=maxV-minV||1;
  const svgW=420, svgH=100;
  const coords = valuePts.map((p,i)=>`${(i/29)*svgW},${svgH-((p-minV)/rangeV)*svgH}`).join(" ");

  return (
    <div style={{maxWidth:1100,margin:"0 auto",padding:"32px 24px",animation:"fadeIn 0.3s ease"}}>
      <button onClick={()=>setPage("market")} style={{background:"transparent",border:"none",color:"var(--text1)",cursor:"pointer",fontSize:14,marginBottom:20,display:"flex",alignItems:"center",gap:6}}>
        ← Back to Market
      </button>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1.4fr",gap:24,marginBottom:24}}>
        {/* LEFT: Item Visual */}
        <div>
          <div className={`bg-rar-${rarColor(item.rarity)}`} style={{
            border:"1px solid",borderRadius:16,padding:32,textAlign:"center",marginBottom:16,
            position:"relative",overflow:"hidden",
          }}>
            <div style={{position:"absolute",inset:0,background:`radial-gradient(ellipse at center, rgba(255,255,255,0.03) 0%, transparent 70%)`}}/>
            <div style={{fontSize:96,marginBottom:16}}>{item.icon}</div>
            <div style={{fontFamily:"var(--font-head)",fontSize:26,fontWeight:700,marginBottom:8}}>{item.name}</div>
            <RarBadge rarity={item.rarity}/>
            <div style={{marginTop:12,color:"var(--text1)",fontSize:14,lineHeight:1.6}}>{item.desc}</div>
          </div>

          {/* Quick Stats */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            {[
              {l:"Owners",v:item.owners,icon:"👥"},
              {l:"Total Copies",v:item.copies,icon:"📦"},
              {l:"Active Listings",v:item.listings,icon:"📋"},
              {l:"Demand Score",v:item.demand+"/100",icon:"📈"},
            ].map(s=>(
              <div key={s.l} style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:8,padding:"12px 14px"}}>
                <div style={{fontSize:16,marginBottom:4}}>{s.icon}</div>
                <div style={{fontFamily:"var(--font-mono)",fontSize:17,fontWeight:700,marginBottom:2}}>{s.v}</div>
                <div style={{fontSize:11,color:"var(--text1)"}}>{s.l}</div>
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT: Value + Info */}
        <div>
          <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:24,marginBottom:16}}>
            <div style={{display:"flex",alignItems:"flex-end",justifyContent:"space-between",marginBottom:4}}>
              <div>
                <div style={{fontSize:12,color:"var(--text2)",letterSpacing:2,textTransform:"uppercase",marginBottom:6}}>Current Value</div>
                <div style={{fontFamily:"var(--font-mono)",fontSize:36,fontWeight:700,color:"var(--gold)"}}>
                  {fmtVal(value)} 💎
                </div>
              </div>
              <div style={{textAlign:"right"}}>
                <div style={{fontSize:12,color:"var(--text2)",marginBottom:4}}>24h Change</div>
                <div style={{fontSize:20,fontWeight:700,color:item.trend>=0?"var(--green)":"var(--red)"}}>
                  {item.trend>=0?"▲":"▼"} {Math.abs(item.trend)}%
                </div>
              </div>
            </div>

            {/* Value Chart */}
            <div style={{marginTop:16,borderRadius:8,overflow:"hidden"}}>
              <svg width="100%" height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} style={{display:"block"}}>
                <defs>
                  <linearGradient id="vg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={item.trend>=0?"#22c55e":"#ef4444"} stopOpacity={0.3}/>
                    <stop offset="100%" stopColor={item.trend>=0?"#22c55e":"#ef4444"} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <polygon points={`0,${svgH} ${coords} ${svgW},${svgH}`} fill="url(#vg)"/>
                <polyline points={coords} fill="none" stroke={item.trend>=0?"#22c55e":"#ef4444"} strokeWidth={2} strokeLinejoin="round"/>
              </svg>
            </div>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:"var(--text2)",marginTop:4}}>
              <span>30 days ago</span><span>Today</span>
            </div>

            {/* Value Formula */}
            <div style={{marginTop:16,padding:12,background:"var(--bg3)",borderRadius:8,fontSize:12,color:"var(--text1)",fontFamily:"var(--font-mono)"}}>
              Value = BaseValue × Scarcity × Demand × Market × Spread
            </div>
          </div>

          {/* TABS */}
          <div style={{display:"flex",gap:4,marginBottom:16,background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:8,padding:4}}>
            {["overview","listings","trades"].map(t=>(
              <button key={t} onClick={()=>setTab(t)} style={{
                flex:1,padding:"7px",background:tab===t?"var(--bg4)":"transparent",
                border:"none",color:tab===t?"var(--text0)":"var(--text1)",borderRadius:6,
                cursor:"pointer",fontSize:13,fontWeight:tab===t?600:400,textTransform:"capitalize",transition:"all 0.15s",
              }}>{t}</button>
            ))}
          </div>

          {tab==="overview"&&(
            <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:20}}>
              <div style={{fontSize:14,fontWeight:600,marginBottom:12}}>Value Breakdown</div>
              {[
                {l:"Scarcity Multiplier",v:`${(1+1000/(item.copies+10)).toFixed(2)}x`,icon:"💎"},
                {l:"Demand Factor",v:`${(0.5+item.demand/100).toFixed(2)}x`,icon:"📊"},
                {l:"Rarity Base",v:`${RARITY_MULT[item.rarity]}x`,icon:"⭐"},
                {l:"Base Value",v:`${fmtVal(item.baseValue)} 💎`,icon:"🔢"},
              ].map(r=>(
                <div key={r.l} style={{display:"flex",justifyContent:"space-between",padding:"8px 0",borderBottom:"1px solid var(--border)"}}>
                  <span style={{fontSize:13,color:"var(--text1)"}}>{r.icon} {r.l}</span>
                  <span style={{fontSize:13,fontFamily:"var(--font-mono)",fontWeight:600}}>{r.v}</span>
                </div>
              ))}
            </div>
          )}
          {tab==="listings"&&(
            <div>
              {itemListings.length===0&&<div style={{color:"var(--text2)",textAlign:"center",padding:20}}>No active listings for this item.</div>}
              {itemListings.map(l=>{
                const seller=l.seller;
                const wanted=l.wantItems.map(id=>availableItems.find(i=>i.id===id)).filter(Boolean);
                return (
                  <div key={l.id} style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:10,padding:16,marginBottom:10}}>
                    <div style={{display:"flex",justifyContent:"space-between",marginBottom:10}}>
                      <div style={{display:"flex",alignItems:"center",gap:8}}>
                        <span style={{fontSize:18}}>👤</span>
                        <div>
                          <div style={{fontSize:13,fontWeight:600}}>{seller?.username}</div>
                          <div style={{fontSize:11,color:"var(--text1)"}}>⭐ {seller?.rep} · {formatDate(l.createdAt)}</div>
                        </div>
                      </div>
                      {l.negotiable&&<span style={{fontSize:11,background:"var(--greenDim)",color:"var(--green)",padding:"3px 8px",borderRadius:4,border:"1px solid rgba(34,197,94,0.3)"}}>Negotiable</span>}
                    </div>
                    <div style={{fontSize:12,color:"var(--text1)",marginBottom:8}}>Wants:</div>
                    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                      {wanted.map(w=>w&&(
                        <span key={w.id} style={{fontSize:12,background:"var(--bg3)",padding:"3px 8px",borderRadius:4}}>{w.icon} {w.name}</span>
                      ))}
                    </div>
                    <div style={{marginTop:10,fontSize:12,color:"var(--gold)"}}>Min value: {fmtVal(l.minValue)} 💎</div>
                  </div>
                );
              })}
            </div>
          )}
          {tab==="trades"&&(
            <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:20}}>
              <h3 style={{fontFamily:"var(--font-head)",fontSize:20,fontWeight:600,marginBottom:16}}>Recent Trades</h3>
              {recentTrades.filter(t=>t.offer?.listing?.item?.id===item.id).slice(0,3).map((t,i)=>(
                <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 0",borderBottom:"1px solid var(--border)"}}>
                  <div>
                    <div style={{fontSize:13,marginBottom:2}}><span style={{fontWeight:600,color:"var(--text0)"}}>{t.userA?.username}</span> ↔ <span style={{fontWeight:500,color:"var(--text1)"}}>{t.userB?.username}</span></div>
                    <div style={{fontSize:12,color:"var(--text2)"}}>{formatDate(t.createdAt)}</div>
                  </div>
                  <span style={{fontSize:12,color:"var(--green)",fontWeight:600}}>Completed</span>
                </div>
              ))}
              {recentTrades.filter(t=>t.offer?.listing?.item?.id===item.id).length===0&&(
                <div style={{color:"var(--text2)",fontSize:13}}>No recent trades for this item.</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* RELATED */}
      {related.length>0&&(
        <div>
          <h3 style={{fontFamily:"var(--font-head)",fontSize:20,fontWeight:600,marginBottom:16}}>Similar Rarity Items</h3>
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:16}}>
            {related.map(rel=>(
              <ItemCard key={rel.id} item={rel} onClick={()=>{setSelectedItem(rel); setPage("item");}}/>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ===== LISTINGS PAGE =====
function ListingsPage({ setPage, items, listings, setListings, user, setTargetListing }) {
  const [showCreate, setShowCreate] = useState(false);
  const [myItem, setMyItem] = useState("");
  const [wantItem, setWantItem] = useState("");
  const [minVal, setMinVal] = useState("");
  const [negotiable, setNegotiable] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const availableItems = items || [];
  const activeListings = listings || [];

  async function createListing() {
    setError("");
    if(!myItem) return;
    const payload = {
      itemId: parseInt(myItem),
      wantItems: wantItem ? [parseInt(wantItem)] : [],
      minValue: parseInt(minVal) || 0,
      negotiable
    };

    if (user) {
      try {
        const created = await fetchJson("/trade/listings", { method: "POST", body: JSON.stringify(payload) });
        setListings([created, ...activeListings]);
        setSuccess(true);
      } catch (err) {
        console.error(err);
        setError(err.message || "Failed to create listing");
        return;
      }
    } else {
      const newL = { id: "l" + Date.now(), seller: { username: "Guest" }, itemId: parseInt(myItem), wantItems: wantItem ? [parseInt(wantItem)] : [], minValue: parseInt(minVal) || 0, negotiable, createdAt: new Date() };
      setListings([newL, ...activeListings]);
      setSuccess(true);
    }

    setShowCreate(false);
    setTimeout(() => setSuccess(false), 3000);
  }

  return (
    <div style={{maxWidth:1100,margin:"0 auto",padding:"32px 24px",animation:"fadeIn 0.3s ease"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:24}}>
        <h1 style={{fontFamily:"var(--font-head)",fontSize:28,fontWeight:700}}>📋 Active Listings</h1>
        <button onClick={()=>setShowCreate(true)} style={{
          background:"var(--accent)",color:"var(--bg0)",border:"none",padding:"10px 20px",
          borderRadius:8,fontWeight:700,fontSize:14,cursor:"pointer",
        }}>+ Create Listing</button>
      </div>

      {success&&(
        <div style={{background:"var(--greenDim)",border:"1px solid rgba(34,197,94,0.3)",borderRadius:8,padding:14,marginBottom:20,color:"var(--green)",fontSize:14,fontWeight:600}}>
          ✅ Listing created successfully!
        </div>
      )}

      {/* CREATE MODAL */}
      {showCreate&&(
        <div style={{
          position:"fixed",inset:0,background:"rgba(0,0,0,0.8)",zIndex:200,
          display:"flex",alignItems:"center",justifyContent:"center",
        }} onClick={e=>{if(e.target===e.currentTarget)setShowCreate(false)}}>
          <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:16,padding:32,width:480,maxWidth:"95vw"}}>
            <h2 style={{fontFamily:"var(--font-head)",fontSize:22,fontWeight:700,marginBottom:20}}>Create New Listing</h2>
            <div style={{marginBottom:14}}>
              <label style={{fontSize:12,color:"var(--text1)",display:"block",marginBottom:6}}>Your Item</label>
              <select value={myItem} onChange={e=>setMyItem(e.target.value)}
                style={{width:"100%",background:"var(--bg3)",border:"1px solid var(--border)",color:"var(--text0)",padding:"9px 12px",borderRadius:8,fontSize:14}}>
                <option value="">Select item...</option>
                {availableItems.map(i=><option key={i.id} value={i.id}>{i.icon} {i.name} ({fmtVal(getItemValue(i))} 💎)</option>)}
              </select>
            </div>
            <div style={{marginBottom:14}}>
              <label style={{fontSize:12,color:"var(--text1)",display:"block",marginBottom:6}}>Wanted Item (optional)</label>
              <select value={wantItem} onChange={e=>setWantItem(e.target.value)}
                style={{width:"100%",background:"var(--bg3)",border:"1px solid var(--border)",color:"var(--text0)",padding:"9px 12px",borderRadius:8,fontSize:14}}>
                <option value="">Any item...</option>
                {availableItems.map(i=><option key={i.id} value={i.id}>{i.icon} {i.name}</option>)}
              </select>
            </div>
            <div style={{marginBottom:14}}>
              <label style={{fontSize:12,color:"var(--text1)",display:"block",marginBottom:6}}>Minimum Value (💎 gems)</label>
              <input value={minVal} onChange={e=>setMinVal(e.target.value)} type="number" placeholder="0"
                style={{width:"100%",background:"var(--bg3)",border:"1px solid var(--border)",color:"var(--text0)",padding:"9px 12px",borderRadius:8,fontSize:14,fontFamily:"var(--font-body)"}}/>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:20}}>
              <input type="checkbox" id="neg" checked={negotiable} onChange={e=>setNegotiable(e.target.checked)}
                style={{width:16,height:16,cursor:"pointer"}}/>
              <label htmlFor="neg" style={{fontSize:14,cursor:"pointer"}}>Open to negotiation</label>
            </div>
            {error && <div style={{color:"var(--red)",fontSize:13,marginBottom:16}}>{error}</div>}
            <div style={{display:"flex",gap:10}}>
              <button onClick={createListing} style={{flex:1,background:"var(--accent)",color:"var(--bg0)",border:"none",padding:"11px",borderRadius:8,fontWeight:700,fontSize:14,cursor:"pointer"}}>
                Post Listing
              </button>
              <button onClick={()=>setShowCreate(false)} style={{flex:1,background:"transparent",border:"1px solid var(--border)",color:"var(--text1)",padding:"11px",borderRadius:8,cursor:"pointer",fontSize:14}}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LISTINGS */}
      <div style={{display:"flex",flexDirection:"column",gap:14}}>
        {listings.map(l=>{
          const seller = l.seller || { username: "Player" };
          const itm=availableItems.find(i=>i.id===l.itemId);
          const wanted=l.wantItems ? l.wantItems.map(id=>availableItems.find(i=>i.id===id)).filter(Boolean) : [];
          const isOwn = user && l.userId === user.id;
          return (
            <div key={l.id} style={{
              background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:20,
              display:"grid",gridTemplateColumns:"1fr 1fr auto",gap:20,alignItems:"center",
            }}>
              {/* Offering */}
              <div>
                <div style={{fontSize:11,color:"var(--text2)",marginBottom:8,textTransform:"uppercase",letterSpacing:1}}>Offering</div>
                {itm&&(
                  <div style={{display:"flex",alignItems:"center",gap:10}}>
                    <span style={{fontSize:28}}>{itm.icon}</span>
                    <div>
                      <div style={{fontSize:15,fontWeight:600}}>{itm.name}</div>
                      <div style={{display:"flex",gap:8,alignItems:"center",marginTop:3}}>
                        <RarBadge rarity={itm.rarity}/>
                        <span style={{fontSize:13,fontFamily:"var(--font-mono)",color:"var(--gold)"}}>{fmtVal(getItemValue(itm))} 💎</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Wants */}
              <div>
                <div style={{fontSize:11,color:"var(--text2)",marginBottom:8,textTransform:"uppercase",letterSpacing:1}}>Wants</div>
                {wanted.length>0 ? wanted.map(w=>w&&(
                  <div key={w.id} style={{display:"flex",alignItems:"center",gap:6,marginBottom:4}}>
                    <span>{w.icon}</span>
                    <span style={{fontSize:13}}>{w.name}</span>
                  </div>
                )) : <span style={{fontSize:13,color:"var(--text1)"}}>Any item</span>}
                {l.minValue>0&&<div style={{fontSize:12,color:"var(--text1)",marginTop:4}}>Min: {fmtVal(l.minValue)} 💎</div>}
                {l.negotiable&&<div style={{fontSize:11,color:"var(--green)",marginTop:4}}>✓ Negotiable</div>}
              </div>

              {/* Actions */}
              <div style={{display:"flex",flexDirection:"column",gap:8,minWidth:120}}>
                <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:6}}>
                  <span style={{fontSize:14}}>👤</span>
                  <div>
                    <div style={{fontSize:12,fontWeight:600}}>{seller.username}</div>
                    <div style={{fontSize:11,color:"var(--text1)"}}>{formatDate(l.createdAt)}</div>
                  </div>
                </div>
                {isOwn ? (
                  <button onClick={async () => {
                    try {
                      await fetchJson(`/trade/listings/${l.id}`, { method: "DELETE" });
                      setListings(ls=>ls.filter(x=>x.id!==l.id));
                    } catch(err) {
                      setError(err.message);
                    }
                  }}
                    style={{background:"var(--redDim)",border:"1px solid rgba(239,68,68,0.3)",color:"var(--red)",padding:"7px",borderRadius:6,cursor:"pointer",fontSize:12,fontWeight:600}}>
                    Remove Listing
                  </button>
                ) : (
                  <button onClick={()=>{setTargetListing(l); setPage("offers");}}
                    style={{background:"var(--accentDim)",border:"1px solid rgba(0,212,255,0.3)",color:"var(--accent)",padding:"7px",borderRadius:6,cursor:"pointer",fontSize:13,fontWeight:600}}>
                    Send Offer →
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ===== OFFERS PAGE =====
function OffersPage({ targetListing, setTargetListing, user, items }) {
  const [step, setStep] = useState(targetListing ? "build" : "dashboard");
  const [sentOffers, setSentOffers] = useState([]);
  const [receivedOffers, setReceivedOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  
  const [activeOffer, setActiveOffer] = useState(null);
  const [myOfferItems, setMyOfferItems] = useState([]);
  const [myGems, setMyGems] = useState(0);
  const [tradeSession, setTradeSession] = useState(null);

  useEffect(() => {
    if (step === "dashboard") {
      setLoading(true);
      fetchJson("/trade/offers/my-offers")
        .then(res => { setSentOffers(res.sent); setReceivedOffers(res.received); })
        .catch(err => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [step]);

  function handleSendOffer() {
    setError("");
    const payload = {
      listingId: targetListing.id,
      senderItems: myOfferItems.map(i => i.id),
      senderGems: myGems,
      receiverItems: [targetListing.itemId],
      receiverGems: 0
    };
    fetchJson("/trade/offers", { method: "POST", body: JSON.stringify(payload) })
      .then(() => { setTargetListing(null); setStep("dashboard"); })
      .catch(err => setError(err.message));
  }

  function handleAccept(offerId) {
    setError("");
    fetchJson("/trade/offers/accept", { method: "POST", body: JSON.stringify({ offerId }) })
      .then((res) => { setTradeSession(res.tradeSession); setStep("session"); })
      .catch(err => setError(err.message));
  }

  function handleDecline(offerId) {
    setError("");
    fetchJson("/trade/offers/decline", { method: "POST", body: JSON.stringify({ offerId }) })
      .then(() => { setStep("dashboard"); setActiveOffer(null); })
      .catch(err => setError(err.message));
  }

  function handleCounter() {
    setError("");
    const payload = {
      offerId: activeOffer.id,
      senderItems: myOfferItems.map(i => i.id),
      senderGems: myGems,
      receiverItems: [activeOffer.listing.itemId],
      receiverGems: 0
    };
    fetchJson("/trade/offers/counter", { method: "POST", body: JSON.stringify(payload) })
      .then(() => { setActiveOffer(null); setStep("dashboard"); })
      .catch(err => setError(err.message));
  }

  if (step === "session" && tradeSession) {
    return (
      <div style={{maxWidth:1100,margin:"0 auto",padding:"32px 24px",animation:"fadeIn 0.3s ease"}}>
        <div style={{textAlign:"center",padding:"48px 24px"}}>
          <div style={{fontSize:64,marginBottom:16}}>🎮</div>
          <h2 style={{fontFamily:"var(--font-head)",fontSize:28,fontWeight:700,marginBottom:8,color:"var(--green)"}}>Trade Session Created!</h2>
          <p style={{color:"var(--text1)",marginBottom:24}}>Both parties have agreed. Complete this trade inside Roblox.</p>
          <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:16,padding:32,maxWidth:480,margin:"0 auto"}}>
            <div style={{marginBottom:20}}>
              <div style={{fontSize:12,color:"var(--text2)",marginBottom:6,textTransform:"uppercase",letterSpacing:2}}>Trade ID</div>
              <div style={{fontFamily:"var(--font-mono)",fontSize:28,fontWeight:700,color:"var(--accent)",letterSpacing:4}}>{tradeSession.tradeCode}</div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,marginBottom:20}}>
              <div style={{background:"var(--bg3)",borderRadius:8,padding:16}}>
                <div style={{fontSize:11,color:"var(--text2)",marginBottom:8}}>TRADE LOCATION</div>
                <div style={{fontWeight:600}}>🗺️ Grand Exchange</div>
                <div style={{fontSize:12,color:"var(--text1)"}}>{tradeSession.location}</div>
              </div>
            </div>
            <div style={{background:"rgba(239,68,68,0.08)",border:"1px solid rgba(239,68,68,0.2)",borderRadius:8,padding:12,fontSize:12,color:"#ef4444",textAlign:"left"}}>
              ⚠️ This trade session expires soon. Both parties must be present.
            </div>
          </div>
          <button onClick={()=>{setStep("dashboard");setTradeSession(null);}} style={{marginTop:20,background:"transparent",border:"1px solid var(--border)",color:"var(--text1)",padding:"10px 24px",borderRadius:8,cursor:"pointer",fontSize:14}}>
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (step === "dashboard") {
    return (
      <div style={{maxWidth:1100,margin:"0 auto",padding:"32px 24px",animation:"fadeIn 0.3s ease"}}>
        <h1 style={{fontFamily:"var(--font-head)",fontSize:28,fontWeight:700,marginBottom:24}}>🤝 Trade Offers</h1>
        {error && <div style={{background:"rgba(239,68,68,0.1)",color:"var(--red)",padding:12,borderRadius:8,marginBottom:20}}>{error}</div>}
        
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:24}}>
          {/* Incoming Offers */}
          <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:20}}>
            <h3 style={{fontFamily:"var(--font-head)",fontSize:18,fontWeight:600,marginBottom:16}}>📥 Incoming Offers</h3>
            {loading ? <div style={{color:"var(--text2)"}}>Loading...</div> : receivedOffers.length === 0 ? <div style={{color:"var(--text2)"}}>No incoming offers.</div> :
              receivedOffers.map(o => (
                <div key={o.id} style={{padding:12,background:"var(--bg3)",border:"1px solid var(--border)",borderRadius:8,marginBottom:10,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <div>
                    <div style={{fontSize:14,fontWeight:600}}>From {o.sender.username}</div>
                    <div style={{fontSize:12,color:"var(--text1)"}}>Offered {o.senderItems.length} items + {o.senderGems}💎</div>
                  </div>
                  <button onClick={()=>{setActiveOffer(o); setStep("review"); setMyOfferItems([]); setMyGems(0);}} style={{background:"var(--accent)",color:"var(--bg0)",border:"none",padding:"6px 12px",borderRadius:6,fontWeight:600,cursor:"pointer",fontSize:12}}>
                    Review
                  </button>
                </div>
              ))
            }
          </div>
          
          {/* Sent Offers */}
          <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:20}}>
            <h3 style={{fontFamily:"var(--font-head)",fontSize:18,fontWeight:600,marginBottom:16}}>📤 Sent Offers</h3>
            {loading ? <div style={{color:"var(--text2)"}}>Loading...</div> : sentOffers.length === 0 ? <div style={{color:"var(--text2)"}}>No sent offers.</div> :
              sentOffers.map(o => (
                <div key={o.id} style={{padding:12,background:"var(--bg3)",border:"1px solid var(--border)",borderRadius:8,marginBottom:10,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <div>
                    <div style={{fontSize:14,fontWeight:600}}>To {o.receiver.username}</div>
                    <div style={{fontSize:12,color:"var(--text1)"}}>Offered {o.senderItems.length} items + {o.senderGems}💎</div>
                  </div>
                  <span style={{fontSize:12,color:o.status==="PENDING"?"var(--gold)":o.status==="ACCEPTED"?"var(--green)":"var(--red)",fontWeight:600}}>{o.status}</span>
                </div>
              ))
            }
          </div>
        </div>
      </div>
    );
  }

  // BUILD OR REVIEW STEP
  const isReview = step === "review" && activeOffer;
  const theirItemIds = isReview ? [activeOffer.listing.itemId] : targetListing ? [targetListing.itemId] : [];
  const theirItems = theirItemIds.map(id => items.find(i=>i.id===id)).filter(Boolean);
  const theirVal = theirItems.reduce((s,i)=>s+getItemValue(i),0);
  
  const myVal = myOfferItems.reduce((s,i)=>s+getItemValue(i),0) + myGems;
  const diff = myVal - theirVal;
  const fairness = Math.abs(diff) < theirVal*0.05 ? "fair" : diff > 0 ? "overpay" : "underpay";

  return (
    <div style={{maxWidth:1100,margin:"0 auto",padding:"32px 24px",animation:"fadeIn 0.3s ease"}}>
      <button onClick={()=>{setStep("dashboard"); setTargetListing(null); setActiveOffer(null);}} style={{background:"transparent",border:"none",color:"var(--text1)",cursor:"pointer",marginBottom:16,fontSize:14}}>← Back</button>
      <h1 style={{fontFamily:"var(--font-head)",fontSize:28,fontWeight:700,marginBottom:24}}>🤝 {isReview ? "Review Offer" : "Build Offer"}</h1>
      {error && <div style={{background:"rgba(239,68,68,0.1)",color:"var(--red)",padding:12,borderRadius:8,marginBottom:20}}>{error}</div>}

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
        {/* LEFT: MY OFFER */}
        <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:20}}>
          <h3 style={{fontFamily:"var(--font-head)",fontSize:18,fontWeight:600,marginBottom:16}}>🧱 Your Offer</h3>
          
          <div style={{marginBottom:16}}>
            <div style={{fontSize:12,color:"var(--text2)",marginBottom:8,textTransform:"uppercase",letterSpacing:1}}>Your Items</div>
            {myOfferItems.length===0&&<div style={{fontSize:13,color:"var(--text2)",padding:10,background:"var(--bg3)",borderRadius:6,textAlign:"center"}}>No items added</div>}
            {myOfferItems.map(item=>(
              <div key={item.id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"8px 10px",background:"var(--bg3)",borderRadius:6,marginBottom:6}}>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <span>{item.icon}</span>
                  <div>
                    <div style={{fontSize:13,fontWeight:500}}>{item.name}</div>
                    <div style={{fontSize:11,fontFamily:"var(--font-mono)",color:"var(--gold)"}}>{fmtVal(getItemValue(item))} 💎</div>
                  </div>
                </div>
                <button onClick={()=>setMyOfferItems(o=>o.filter(i=>i.id!==item.id))} style={{background:"var(--redDim)",border:"none",color:"var(--red)",padding:"3px 8px",borderRadius:4,cursor:"pointer",fontSize:13}}>✕</button>
              </div>
            ))}
          </div>

          <div style={{marginBottom:12}}>
            <div style={{fontSize:12,color:"var(--text2)",marginBottom:6}}>Add item to offer:</div>
            <select onChange={e=>{
              const id = parseInt(e.target.value);
              const item = items.find(i=>i.id===id);
              if(item && !myOfferItems.find(i=>i.id===id)) setMyOfferItems(o=>[...o,item]);
              e.target.value="";
            }} style={{width:"100%",background:"var(--bg3)",border:"1px solid var(--border)",color:"var(--text0)",padding:"9px 12px",borderRadius:8,fontSize:14}}>
              <option value="">Select an item...</option>
              {items.map(i=><option key={i.id} value={i.id}>{i.icon} {i.name} ({fmtVal(getItemValue(i))}💎)</option>)}
            </select>
          </div>

          <div style={{marginBottom:16}}>
            <div style={{fontSize:12,color:"var(--text2)",marginBottom:6}}>Add Gems 💎</div>
            <div style={{display:"flex",gap:8}}>
              {[0,500,1000,5000,10000].map(g=>(
                <button key={g} onClick={()=>setMyGems(g)}
                  style={{background:myGems===g?"var(--goldDim)":"var(--bg3)",border:myGems===g?"1px solid rgba(245,197,66,0.4)":"1px solid var(--border)",
                  color:myGems===g?"var(--gold)":"var(--text1)",padding:"5px 10px",borderRadius:6,cursor:"pointer",fontSize:12,fontFamily:"var(--font-mono)"}}>
                  {g===0?"None":fmtVal(g)}
                </button>
              ))}
            </div>
          </div>

          {/* VALUE INDICATOR */}
          <div style={{
            padding:16,borderRadius:10,border:"1px solid",
            background: fairness==="fair"?"var(--greenDim)":fairness==="overpay"?"rgba(168,85,247,0.1)":"var(--redDim)",
            borderColor: fairness==="fair"?"rgba(34,197,94,0.3)":fairness==="overpay"?"rgba(168,85,247,0.3)":"rgba(239,68,68,0.3)",
          }}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,textAlign:"center"}}>
              <div>
                <div style={{fontSize:11,color:"var(--text2)",marginBottom:3}}>YOUR VALUE</div>
                <div style={{fontFamily:"var(--font-mono)",fontWeight:700,color:"var(--text0)"}}>{fmtVal(myVal)} 💎</div>
              </div>
              <div>
                <div style={{fontSize:11,color:"var(--text2)",marginBottom:3}}>STATUS</div>
                <div style={{fontWeight:700,fontSize:14,color:fairness==="fair"?"var(--green)":fairness==="overpay"?"var(--purple)":"var(--red)"}}>
                  {fairness==="fair"?"✓ Fair":fairness==="overpay"?"▲ Overpay":"▼ Underpay"}
                </div>
              </div>
              <div>
                <div style={{fontSize:11,color:"var(--text2)",marginBottom:3}}>THEIR VALUE</div>
                <div style={{fontFamily:"var(--font-mono)",fontWeight:700,color:"var(--text0)"}}>{fmtVal(theirVal)} 💎</div>
              </div>
            </div>
          </div>

          <div style={{display:"flex",gap:8,marginTop:16}}>
            {isReview ? (
              <button onClick={handleCounter} disabled={myOfferItems.length===0 && myGems===0}
                style={{flex:1,background:"var(--accent)",color:"var(--bg0)",border:"none",padding:"11px",borderRadius:8,fontWeight:700,fontSize:14,cursor:"pointer",opacity:myOfferItems.length===0&&myGems===0?0.4:1}}>
                Send Counter Offer
              </button>
            ) : (
              <button onClick={handleSendOffer} disabled={myOfferItems.length===0 && myGems===0}
                style={{flex:1,background:"var(--accent)",color:"var(--bg0)",border:"none",padding:"11px",borderRadius:8,fontWeight:700,fontSize:14,cursor:"pointer",opacity:myOfferItems.length===0&&myGems===0?0.4:1}}>
                Send Offer
              </button>
            )}
          </div>
        </div>

        {/* RIGHT: THEIR OFFER OR TARGET LISTING */}
        <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:20}}>
          <h3 style={{fontFamily:"var(--font-head)",fontSize:16,fontWeight:600,marginBottom:12}}>
            {isReview ? "📨 Original Offer" : "🎯 Target Listing"}
          </h3>
          {isReview && activeOffer && (
            <div style={{marginBottom:16,padding:12,background:"var(--bg3)",borderRadius:8}}>
              <div style={{fontSize:12,color:"var(--text2)",marginBottom:8}}>They offered:</div>
              {activeOffer.senderItems.map(itemId => {
                const i = items.find(x=>x.id===itemId);
                return i ? <div key={i.id}>{i.icon} {i.name} ({fmtVal(getItemValue(i))}💎)</div> : null;
              })}
              {activeOffer.senderGems > 0 && <div>+ {activeOffer.senderGems}💎</div>}
            </div>
          )}

          <div style={{fontSize:12,color:"var(--text2)",marginBottom:8}}>They want:</div>
          {theirItems.map(item=>(
            <div key={item.id} style={{display:"flex",alignItems:"center",gap:10,padding:"8px 10px",background:"var(--bg3)",borderRadius:6,marginBottom:6}}>
              <span style={{fontSize:24}}>{item.icon}</span>
              <div>
                <div style={{fontSize:13,fontWeight:500}}>{item.name}</div>
                <RarBadge rarity={item.rarity}/>
                <span style={{fontSize:11,fontFamily:"var(--font-mono)",color:"var(--gold)",marginLeft:8}}>{fmtVal(getItemValue(item))} 💎</span>
              </div>
            </div>
          ))}

          {isReview && (
            <div style={{display:"flex",gap:8,marginTop:20}}>
              <button onClick={()=>handleAccept(activeOffer.id)}
                style={{flex:1,background:"var(--greenDim)",border:"1px solid rgba(34,197,94,0.3)",color:"var(--green)",padding:"10px",borderRadius:8,fontWeight:700,cursor:"pointer",fontSize:13}}>
                ✓ Accept Trade
              </button>
              <button onClick={()=>handleDecline(activeOffer.id)}
                style={{flex:1,background:"var(--redDim)",border:"1px solid rgba(239,68,68,0.3)",color:"var(--red)",padding:"10px",borderRadius:8,cursor:"pointer",fontSize:13}}>
                ✕ Decline
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


// ===== NOTIFICATIONS PAGE =====
function NotificationsPage({ notifications, loading, error, onMarkRead }) {
  if (loading) {
    return <div style={{padding:120,textAlign:"center",color:"var(--text1)"}}>Loading notifications...</div>;
  }
  if (error) {
    return <div style={{padding:120,textAlign:"center",color:"var(--red)"}}>Unable to load notifications: {error}</div>;
  }
  if (!notifications || notifications.length === 0) {
    return (
      <div style={{padding:120,textAlign:"center",color:"var(--text1)"}}>
        <div style={{fontSize:24,marginBottom:10}}>No notifications yet</div>
        <div style={{fontSize:14,color:"var(--text2)"}}>You will see alerts for offers, admin announcements, and trade updates here.</div>
      </div>
    );
  }

  return (
    <div style={{maxWidth:900,margin:"0 auto",padding:"32px 24px",animation:"fadeIn 0.3s ease"}}>
      <h1 style={{fontFamily:"var(--font-head)",fontSize:28,fontWeight:700,marginBottom:24}}>🔔 Notifications</h1>
      <div style={{display:"grid",gap:14}}>
        {notifications.map(notification => (
          <div key={notification.id} style={{background:notification.read?"var(--bg2)":"var(--bg3)",border:"1px solid var(--border)",borderRadius:14,padding:18,display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:12}}>
            <div>
              <div style={{fontSize:15,fontWeight:700,color:"var(--text0)",marginBottom:6}}>{notification.title}</div>
              <div style={{fontSize:13,color:"var(--text1)",marginBottom:10}}>{notification.message}</div>
              <div style={{fontSize:11,color:"var(--text2)",textTransform:"uppercase",letterSpacing:1}}>{notification.type.replace(/_/g, " ")}</div>
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:8,alignItems:"flex-end"}}>
              <span style={{fontSize:11,color:notification.read?"var(--text2)":"var(--accent)",fontWeight:700}}>{notification.read?"Read":"Unread"}</span>
              {!notification.read && (
                <button onClick={() => onMarkRead(notification.id)} style={{background:"var(--accent)",border:"none",color:"var(--bg0)",padding:"8px 14px",borderRadius:8,cursor:"pointer",fontSize:12,fontWeight:700}}>
                  Mark as read
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ===== PROFILE PAGE =====
function ProfilePage({ user, items }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchJson("/trade/sessions")
        .then(data => setHistory(data))
        .catch(err => console.error("Failed to load history", err))
        .finally(() => setLoading(false));
    }
  }, [user]);
  if (!user) {
    return (
      <div style={{padding:120,textAlign:"center",color:"var(--text1)"}}>
        <div style={{fontSize:24,fontWeight:700,marginBottom:12}}>Profile not available</div>
        <div style={{fontSize:14,color:"var(--text2)",marginBottom:20}}>Please sign in to access your profile and trading history.</div>
      </div>
    );
  }

  return (
    <div style={{maxWidth:1000,margin:"0 auto",padding:"32px 24px",animation:"fadeIn 0.3s ease"}}>
      {/* HEADER */}
      <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:16,padding:32,marginBottom:24,display:"flex",alignItems:"center",gap:24,position:"relative",overflow:"hidden"}}>
        <div style={{position:"absolute",inset:0,background:"radial-gradient(ellipse at top left, rgba(0,212,255,0.04) 0%, transparent 60%)"}}/>
        <div style={{width:80,height:80,borderRadius:"50%",background:"var(--accentDim)",border:"2px solid var(--accent)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:36,flexShrink:0}}>
          👤
        </div>
        <div style={{flex:1}}>
          <div style={{fontFamily:"var(--font-head)",fontSize:26,fontWeight:700,marginBottom:6}}>{user.username}</div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:10}}>
            <span style={{fontSize:11,background:"var(--bg3)",color:"var(--accent)",padding:"3px 10px",borderRadius:20,border:"1px solid rgba(0,212,255,0.2)",fontWeight:600}}>
              Joined {formatDate(user.createdAt)}
            </span>
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:20,textAlign:"center"}}>
          <div>
            <div style={{fontFamily:"var(--font-mono)",fontSize:24,fontWeight:700,color:"var(--gold)"}}>{user.tradesCount}</div>
            <div style={{fontSize:12,color:"var(--text1)"}}>Trades</div>
          </div>
          <div>
            <div style={{fontFamily:"var(--font-mono)",fontSize:24,fontWeight:700,color:"var(--accent)"}}>{user.rep}</div>
            <div style={{fontSize:12,color:"var(--text1)"}}>Reputation</div>
          </div>
          <div>
            <div style={{fontFamily:"var(--font-mono)",fontSize:24,fontWeight:700}}><TrustBadge score={user.trustScore}/></div>
            <div style={{fontSize:12,color:"var(--text1)"}}>Trust Score</div>
          </div>
        </div>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
        {/* Inventory */}
        <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:20}}>
          <h3 style={{fontFamily:"var(--font-head)",fontSize:18,fontWeight:600,marginBottom:16}}>🎒 My Inventory</h3>
          {(items || []).slice(0,5).map(item=>(
            <div key={item.id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 0",borderBottom:"1px solid var(--border)"}}>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <span style={{fontSize:22}}>{item.icon}</span>
                <div>
                  <div style={{fontSize:13,fontWeight:500}}>{item.name}</div>
                  <RarBadge rarity={item.rarity}/>
                </div>
              </div>
              <div style={{fontFamily:"var(--font-mono)",fontSize:13,color:"var(--gold)"}}>{fmtVal(getItemValue(item))} 💎</div>
            </div>
          ))}
        </div>

        {/* Trade History */}
        <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:20}}>
          <h3 style={{fontFamily:"var(--font-head)",fontSize:18,fontWeight:600,marginBottom:16}}>📊 Trade History</h3>
          {loading ? <div style={{fontSize:13,color:"var(--text2)"}}>Loading history...</div> :
          history.length === 0 ? <div style={{fontSize:13,color:"var(--text2)"}}>No completed trades yet.</div> :
          history.slice(0, 5).map((t,i)=>(
            <div key={i} style={{padding:"10px 0",borderBottom:"1px solid var(--border)"}}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                <span style={{fontSize:13}}><span style={{color:"var(--accent)"}}>{t.userA?.username}</span> ↔ <span style={{color:"var(--text0)"}}>{t.userB?.username}</span></span>
                <span style={{fontSize:12,color:"var(--green)",fontWeight:600}}>{t.status || "Completed"}</span>
              </div>
              <div style={{fontSize:11,color:"var(--text2)"}}>{t.offer?.listing?.item?.name || "Trade Items"} · {formatDate(t.createdAt)}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Trust Score Breakdown */}
      <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:24,marginTop:20}}>
        <h3 style={{fontFamily:"var(--font-head)",fontSize:18,fontWeight:600,marginBottom:16}}>🛡️ Trust Score Breakdown</h3>
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:16}}>
          {[
            {l:"Completed Trades",v:user.trades,max:1000,icon:"🤝"},
            {l:"Positive Reviews",v:42,max:50,icon:"⭐"},
            {l:"Listing Accuracy",v:98,max:100,icon:"✅"},
            {l:"Account Age (days)",v:380,max:365,icon:"📅"},
          ].map(s=>(
            <div key={s.l}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:6}}>
                <span style={{fontSize:12,color:"var(--text1)"}}>{s.icon} {s.l}</span>
                <span style={{fontSize:12,fontFamily:"var(--font-mono)"}}>{s.v}</span>
              </div>
              <div style={{height:4,background:"var(--bg4)",borderRadius:2,overflow:"hidden"}}>
                <div style={{height:"100%",width:`${Math.min(100,(s.v/s.max)*100)}%`,background:"var(--accent)",borderRadius:2}}/>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ===== ADMIN PAGE =====
function AdminPage({ stats, items }) {
  const [tab, setTab] = useState("overview");
  const [securityLogs, setSecurityLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (tab === "logs") {
      setLoading(true);
      fetchJson("/admin/security-events")
        .then(data => setSecurityLogs(data))
        .catch(err => console.error(err))
        .finally(() => setLoading(false));
    }
  }, [tab]);

  return (
    <div style={{maxWidth:1200,margin:"0 auto",padding:"32px 24px",animation:"fadeIn 0.3s ease"}}>
      <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:24}}>
        <h1 style={{fontFamily:"var(--font-head)",fontSize:28,fontWeight:700}}>🛡️ Admin Dashboard</h1>
        <span style={{fontSize:12,background:"var(--redDim)",color:"var(--red)",padding:"3px 10px",borderRadius:4,border:"1px solid rgba(239,68,68,0.3)",fontWeight:600}}>RESTRICTED</span>
      </div>

      {/* ADMIN STATS */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:14,marginBottom:24}}>
        {[
          {l:"Active Listings",v:stats?.activeListings||0,color:"var(--accent)"},
          {l:"Completed Trades",v:stats?.completedTrades||0,color:"var(--green)"},
          {l:"Items Tracked",v:stats?.totalItems||0,color:"var(--gold)"},
          {l:"Registered Users",v:stats?.totalUsers||0,color:"var(--purple)"},
        ].map(s=>(
          <div key={s.l} style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:10,padding:"16px 18px"}}>
            <div style={{fontFamily:"var(--font-mono)",fontSize:24,fontWeight:700,color:s.color,marginBottom:4}}>{s.v}</div>
            <div style={{fontSize:12,color:"var(--text1)"}}>{s.l}</div>
          </div>
        ))}
      </div>

      {/* TABS */}
      <div style={{display:"flex",gap:4,background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:8,padding:4,marginBottom:20,width:"fit-content"}}>
        {["overview","values","logs"].map(t=>(
          <button key={t} onClick={()=>setTab(t)} style={{
            padding:"7px 16px",background:tab===t?"var(--bg4)":"transparent",
            border:"none",color:tab===t?"var(--text0)":"var(--text1)",borderRadius:6,
            cursor:"pointer",fontSize:13,fontWeight:tab===t?600:400,textTransform:"capitalize",
          }}>{t}</button>
        ))}
      </div>

      {tab==="values"&&(
        <div>
          <h3 style={{fontFamily:"var(--font-head)",fontSize:18,fontWeight:600,marginBottom:16}}>💎 Item Value Controls</h3>
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            {(items||[]).slice(0,8).map(item=>(
              <div key={item.id} style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:10,padding:"14px 18px",display:"flex",alignItems:"center",gap:16}}>
                <span style={{fontSize:20}}>{item.icon}</span>
                <div style={{flex:1}}>
                  <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:2}}>
                    <span style={{fontSize:14,fontWeight:600}}>{item.name}</span>
                    <RarBadge rarity={item.rarity}/>
                  </div>
                  <div style={{fontSize:12,color:"var(--text1)"}}>Base: {fmtVal(item.baseValue)} · Current: {fmtVal(getItemValue(item))}</div>
                </div>
                <div style={{display:"flex",gap:6}}>
                  <button style={{background:"var(--bg3)",border:"1px solid var(--border)",color:"var(--text1)",padding:"5px 12px",borderRadius:6,cursor:"pointer",fontSize:12}}>Override Value</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {(tab==="overview"||tab==="logs")&&(
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
          <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:20}}>
            <h3 style={{fontFamily:"var(--font-head)",fontSize:16,fontWeight:600,marginBottom:14}}>📈 Platform Analytics</h3>
            <div style={{color:"var(--text2)",fontSize:13}}>Live analytics streaming from database...</div>
            <div style={{marginTop:12, display:"flex", justifyContent:"space-between", padding:"8px 0", borderBottom:"1px solid var(--border)"}}>
              <span style={{fontSize:13,color:"var(--text1)"}}>Total Items</span>
              <span style={{fontSize:13,fontFamily:"var(--font-mono)",fontWeight:600}}>{stats?.totalItems||0}</span>
            </div>
            <div style={{display:"flex", justifyContent:"space-between", padding:"8px 0", borderBottom:"1px solid var(--border)"}}>
              <span style={{fontSize:13,color:"var(--text1)"}}>Active Listings</span>
              <span style={{fontSize:13,fontFamily:"var(--font-mono)",fontWeight:600}}>{stats?.activeListings||0}</span>
            </div>
          </div>

          <div style={{background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:20}}>
            <h3 style={{fontFamily:"var(--font-head)",fontSize:16,fontWeight:600,marginBottom:14}}>🔒 Security Log</h3>
            {loading ? <div style={{color:"var(--text2)",fontSize:13}}>Loading security events...</div> :
            securityLogs.length === 0 ? <div style={{color:"var(--text2)",fontSize:13}}>No recent security events.</div> :
            securityLogs.map((e,i)=>(
              <div key={i} style={{padding:"8px 0",borderBottom:"1px solid var(--border)",display:"flex",justifyContent:"space-between"}}>
                <span style={{fontSize:12,color:e.level==="error"||e.level==="high"?"var(--red)":"var(--orange)"}}>{e.message}</span>
                <span style={{fontSize:11,color:"var(--text2)"}}>{formatDate(e.timestamp)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ===== MAIN APP =====
function RegisterPage({ setPage }) {
  const [username, setUsername] = useState("");
  const [robloxUsername, setRobloxUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [avatar, setAvatar] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submitRegister() {
    setError("");
    setMessage("");
    if (!username || !robloxUsername || !password || !confirmPassword) {
      setError("Please complete all required fields.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await fetchJson("/auth/register", {
        method: "POST",
        body: JSON.stringify({ username, robloxUsername, password, confirmPassword, avatar })
      });
      setMessage("Account created successfully. Please sign in.");
      setUsername("");
      setRobloxUsername("");
      setPassword("");
      setConfirmPassword("");
      setAvatar("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{maxWidth:420,margin:"120px auto",padding:32,background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:20}}>
      <h1 style={{fontFamily:"var(--font-head)",fontSize:28,fontWeight:700,marginBottom:16}}>Create Account</h1>
      <div style={{display:"grid",gap:16}}>
        <input value={username} onChange={e=>setUsername(e.target.value)} placeholder="Username"
          style={{width:"100%",background:"var(--bg3)",border:"1px solid var(--border)",color:"var(--text0)",padding:"12px",borderRadius:10,fontSize:14}}/>
        <input value={robloxUsername} onChange={e=>setRobloxUsername(e.target.value)} placeholder="Roblox Username"
          style={{width:"100%",background:"var(--bg3)",border:"1px solid var(--border)",color:"var(--text0)",padding:"12px",borderRadius:10,fontSize:14}}/>
        <input value={avatar} onChange={e=>setAvatar(e.target.value)} placeholder="Avatar (optional emoji)"
          style={{width:"100%",background:"var(--bg3)",border:"1px solid var(--border)",color:"var(--text0)",padding:"12px",borderRadius:10,fontSize:14}}/>
        <input value={password} onChange={e=>setPassword(e.target.value)} type="password" placeholder="Password"
          style={{width:"100%",background:"var(--bg3)",border:"1px solid var(--border)",color:"var(--text0)",padding:"12px",borderRadius:10,fontSize:14}}/>
        <input value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} type="password" placeholder="Confirm Password"
          style={{width:"100%",background:"var(--bg3)",border:"1px solid var(--border)",color:"var(--text0)",padding:"12px",borderRadius:10,fontSize:14}}/>
        {error && <div style={{color:"var(--red)",fontSize:13}}>{error}</div>}
        {message && <div style={{color:"var(--green)",fontSize:13}}>{message}</div>}
        <button onClick={submitRegister} disabled={loading}
          style={{background:"var(--accent)",color:"var(--bg0)",border:"none",padding:"12px",borderRadius:10,fontWeight:700,cursor:"pointer",fontSize:15,opacity:loading?0.6:1}}>
          {loading?"Creating account...":"Create account"}
        </button>
        <button onClick={()=>setPage("login")} style={{background:"transparent",border:"1px solid var(--border)",color:"var(--text1)",padding:"12px",borderRadius:10,cursor:"pointer",fontSize:14}}>
          Already have an account? Sign in
        </button>
      </div>
    </div>
  );
}

function LoginPage({ onLogin, setPage }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submitLogin() {
    setError("");
    if (!username || !password) {
      setError("Please enter username and password.");
      return;
    }
    setLoading(true);
    try {
      const data = await fetchJson("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password, deviceFingerprint: "web-client" })
      });
      if (data.accessToken) {
        setStoredAccessToken(data.accessToken);
        onLogin(data.user);
        setPage("home");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{maxWidth:420,margin:"120px auto",padding:32,background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:20}}>
      <h1 style={{fontFamily:"var(--font-head)",fontSize:28,fontWeight:700,marginBottom:16}}>Sign in</h1>
      <div style={{display:"grid",gap:16}}>
        <input value={username} onChange={e=>setUsername(e.target.value)} placeholder="Username"
          style={{width:"100%",background:"var(--bg3)",border:"1px solid var(--border)",color:"var(--text0)",padding:"12px",borderRadius:10,fontSize:14}}/>
        <input value={password} onChange={e=>setPassword(e.target.value)} type="password" placeholder="Password"
          style={{width:"100%",background:"var(--bg3)",border:"1px solid var(--border)",color:"var(--text0)",padding:"12px",borderRadius:10,fontSize:14}}/>
        {error && <div style={{color:"var(--red)",fontSize:13}}>{error}</div>}
        <button onClick={submitLogin} disabled={loading}
          style={{background:"var(--accent)",color:"var(--bg0)",border:"none",padding:"12px",borderRadius:10,fontWeight:700,cursor:"pointer",fontSize:15,opacity:loading?0.6:1}}>
          {loading?"Signing in...":"Sign In"}
        </button>
        <button onClick={()=>setPage("register")} style={{background:"transparent",border:"1px solid var(--border)",color:"var(--text1)",padding:"12px",borderRadius:10,cursor:"pointer",fontSize:14}}>
          Create new account
        </button>
        <button onClick={()=>setPage("home")} style={{background:"transparent",border:"1px solid var(--border)",color:"var(--text1)",padding:"12px",borderRadius:10,cursor:"pointer",fontSize:14}}>
          Back to Home
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState("home");
  const [selectedItem, setSelectedItem] = useState(null);
  const [notifCount, setNotifCount] = useState(0);
  const [user, setUser] = useState(null);
  const [items, setItems] = useState([]);
  const [listings, setListings] = useState([]);
  const [stats, setStats] = useState({ activeListings: 0, completedTrades: 0, totalItems: 0, totalUsers: 0 });
  const [recentTrades, setRecentTrades] = useState([]);
  const [targetListing, setTargetListing] = useState(null);
  const [loadingApp, setLoadingApp] = useState(true);
  const [serverError, setServerError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const socketRef = useRef(null);

  const loadAppData = useCallback(async () => {
    try {
      const refreshed = await tryRefreshToken();
      if (refreshed) {
        const currentUser = await fetchJson("/auth/me");
        setUser(currentUser);
      }
    } catch (err) {
      console.warn("Unable to fetch profile", err);
      setUser(null);
    }

    try {
      const [itemData, listingData, statsData, tradesData] = await Promise.all([
        fetchJson("/trade/items"),
        fetchJson("/trade/listings"),
        fetchJson("/trade/stats"),
        fetchJson("/trade/recent-trades")
      ]);
      setItems(itemData);
      setListings(listingData);
      setStats(statsData);
      setRecentTrades(tradesData);
      setServerError("");
    } catch (err) {
      console.error("Backend fetch failed", err);
      setServerError(err.message || "Unable to connect to backend");
    } finally {
      setLoadingApp(false);
    }
  }, []);

  useEffect(() => {
    loadAppData();
  }, [loadAppData]);

  useEffect(() => {
    if (!user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return;
    }

    const token = getStoredAccessToken();
    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket"],
      autoConnect: true
    });

    socket.on("connect_error", (err) => {
      console.warn("Socket connect failed", err.message);
    });
    socket.on("connect", () => {
      console.log("Socket connected", socket.id);
    });
    socket.on("receive_trade_message", (msg) => {
      console.log("Trade message", msg);
    });
    socket.on("unread_count", (count) => {
      setNotifCount(count);
    });
    socket.on("notification", (notif) => {
      console.log("New notification", notif);
      setNotifCount(c => c + 1);
    });
    socket.on("global_announcement", (ann) => {
      setAnnouncement(ann.message);
      setTimeout(() => setAnnouncement(""), 10000);
    });
    socket.on("inventory_synced", (data) => {
      console.log("Inventory synced", data);
      // Refresh items/stats logic could go here if needed
    });
    socketRef.current = socket;

    return () => {
      if (socket) socket.disconnect();
    };
  }, [user]);

  async function handleLogout() {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch (err) {
      console.warn("Logout failed", err);
    }
    clearStoredAccessToken();
    setUser(null);
    setPage("home");
  }

  const renderPage = () => {
    if (loadingApp) {
      return <div style={{padding:120,textAlign:"center",color:"var(--text1)"}}>Loading marketplace...</div>;
    }
    if (serverError) {
      return <div style={{padding:120,textAlign:"center",color:"var(--red)"}}>Unable to reach backend: {serverError}</div>;
    }

    switch(page) {
      case "login": return <LoginPage onLogin={setUser} setPage={setPage} />;
      case "register": return <RegisterPage setPage={setPage} />;
      case "home": return <HomePage setPage={setPage} setSelectedItem={setSelectedItem} items={items} stats={stats} recentTrades={recentTrades} />;
      case "market": return <MarketPage setPage={setPage} setSelectedItem={setSelectedItem} items={items} />;
      case "item": return <ItemDetailPage item={selectedItem} setPage={setPage} items={items} listings={listings} recentTrades={recentTrades} setSelectedItem={setSelectedItem} />;
      case "listings": return <ListingsPage setPage={setPage} items={items} listings={listings} setListings={setListings} user={user} setTargetListing={setTargetListing} />;
      case "offers": return <OffersPage targetListing={targetListing} setTargetListing={setTargetListing} user={user} items={items} />;
      case "profile": return <ProfilePage user={user} items={items} />;
      case "admin": return <AdminPage stats={stats} items={items} />;
      default: return <HomePage setPage={setPage} setSelectedItem={setSelectedItem} items={items} stats={stats} recentTrades={recentTrades} />;
    }
  };

  return (
    <>
      <style>{FONTS + CSS}</style>
      <div style={{minHeight:"100vh",background:"var(--bg0)"}}>
        <Nav page={page} setPage={setPage} notifCount={notifCount} user={user} onLogout={handleLogout} />
        <LiveTicker recentTrades={recentTrades} />
        <main style={{minHeight:"calc(100vh - 90px)"}}>
          {announcement && (
            <div style={{background:"var(--purpleDim)",color:"var(--purple)",textAlign:"center",padding:"12px",fontWeight:600,borderBottom:"1px solid rgba(168,85,247,0.3)"}}>
              📢 {announcement}
            </div>
          )}
          {renderPage()}
        </main>
        <footer style={{
          background:"var(--bg1)",borderTop:"1px solid var(--border)",
          padding:"20px 24px",textAlign:"center",
          fontFamily:"var(--font-body)",fontSize:13,color:"var(--text2)",
        }}>
          <div style={{marginBottom:4}}>⚡ <strong style={{color:"var(--accent)"}}>SoulRend TradeHub</strong> — Secure Roblox Item Marketplace</div>
          <div>All trades monitored · Anti-scam protected · Real-money trading strictly prohibited</div>
        </footer>
      </div>
    </>
  );
}
