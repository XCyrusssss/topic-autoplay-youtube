import React from "react";
import {
  AbsoluteFill,
  Composition,
  Easing,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { staticFile } from "remotion";
import { loadFont } from "@remotion/fonts";

const fontFamily = "Inter";
for (const w of ["400", "500", "600", "700"]) {
  loadFont({ family: fontFamily, url: staticFile(`inter-latin-${w}-normal.woff2`), weight: w });
}

// Colours match the extension: dark surfaces, one lime accent.
const C = {
  bg: "#0b0b0c",
  page: "#111113",
  line: "rgba(255,255,255,0.08)",
  text: "#f1f1f1",
  muted: "#9a9a9f",
  accent: "#c6f432",
  accentInk: "#141a00",
  danger: "#ff6b5e",
};

const ease = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const tween = (f: number, a: number, b: number, from = 0, to = 1) =>
  interpolate(f, [a, b], [from, to], { ...clamp, easing: ease });

type Vid = { title: string; channel: string; hue: number; on: boolean; tag?: string };

const HOME: Vid[] = [
  { title: "Kesariya full song", channel: "Sony Music", hue: 18, on: false },
  { title: "Iron Man edit | Believer 4K", channel: "Stark Edits", hue: 2, on: true },
  { title: "Easy paneer recipe", channel: "Home Kitchen", hue: 40, on: false },
  { title: "My morning routine vlog", channel: "Daily Vlogs", hue: 200, on: false },
  { title: "Top 10 phones of 2026", channel: "Tech Talk", hue: 260, on: false },
  { title: "Lofi beats to study to", channel: "Chill Room", hue: 300, on: false },
];

const UPNEXT: Vid[] = [
  { title: "Tony Stark edit | After Dark", channel: "Marvel Cuts", hue: 8, on: true },
  { title: "Kesariya full song", channel: "Sony Music", hue: 18, on: false },
  { title: "Tony Stark 4K Scene Pack | Free Clips", channel: "Twixtor Clips", hue: 210, on: false, tag: "Scene pack" },
  { title: "IRONMAN | Phonk edit", channel: "Phonk Edits", hue: 350, on: true },
  { title: "Iron Man 3 official trailer", channel: "Marvel", hue: 28, on: false, tag: "Trailer" },
  { title: "Iron Man x Spider-Man edit", channel: "Web Edits", hue: 0, on: true },
  { title: "My morning routine vlog", channel: "Daily Vlogs", hue: 200, on: false },
];

const Thumb: React.FC<{ hue: number; w: number; h: number; dim?: number }> = ({ hue, w, h, dim = 1 }) => (
  <div
    style={{
      width: w,
      height: h,
      borderRadius: 12,
      flex: "none",
      background: `radial-gradient(120% 90% at 20% 15%, hsl(${hue} 70% 46%) 0%, hsl(${hue} 55% 22%) 55%, hsl(${hue} 40% 10%) 100%)`,
      position: "relative",
      overflow: "hidden",
      opacity: dim,
    }}
  >
    <div style={{ position: "absolute", right: 8, bottom: 8, padding: "2px 6px", borderRadius: 6, background: "rgba(0,0,0,0.7)", color: C.text, fontSize: 14, fontWeight: 500 }}>
      3:12
    </div>
  </div>
);

const Lock: React.FC<{ size?: number; color?: string }> = ({ size = 18, color = "currentColor" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flex: "none" }}>
    <rect x="5" y="10.5" width="14" height="10" rx="2.5" fill={color} />
    <path d="M8 10.5V8a4 4 0 1 1 8 0v2.5" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

const Pill: React.FC = () => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "4px 12px 4px 9px", borderRadius: 999, background: C.accent, color: C.accentInk, fontSize: 17, fontWeight: 600, alignSelf: "flex-start" }}>
    <Lock size={15} color={C.accentInk} />
    Locked to
  </div>
);

const PAGE_W = 1600;
const PAGE_H = 840;
const QUERY = "iron man edits";

const SearchBar: React.FC<{ t: number }> = ({ t }) => {
  const typed = Math.max(0, Math.min(QUERY.length, Math.floor((t - 22) / 3)));
  const cleared = t > 345;
  const text = cleared ? "" : QUERY.slice(0, typed);
  const focused = t > 18 && t < 95;
  const caret = focused && Math.floor(t / 8) % 2 === 0;
  const press = tween(t, 78, 84) - tween(t, 84, 92);
  return (
    <div style={{ width: 640, height: 52, borderRadius: 999, border: `1px solid ${focused ? "rgba(198,244,50,0.6)" : C.line}`, background: "#121214", display: "flex", alignItems: "center", padding: "0 22px", color: C.text, fontSize: 21, gap: 4 }}>
      <span>{text || <span style={{ color: C.muted }}>{focused ? "" : "Search"}</span>}</span>
      <span style={{ width: 2, height: 24, background: caret ? C.text : "transparent" }} />
      <div style={{ flex: 1 }} />
      <svg width="24" height="24" viewBox="0 0 24 24" style={{ scale: String(1 - press * 0.15) }}>
        <circle cx="10.5" cy="10.5" r="6.5" stroke={C.text} strokeWidth="2" fill="none" />
        <path d="M15.5 15.5 20 20" stroke={C.text} strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
};

const TopBar: React.FC<{ t: number }> = ({ t }) => {
  const homePress = tween(t, 336, 342) - tween(t, 342, 352);
  return (
    <div style={{ height: 92, display: "flex", alignItems: "center", padding: "0 36px", gap: 28, borderBottom: `1px solid ${C.line}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 16px", borderRadius: 12, background: homePress > 0 ? "rgba(255,255,255,0.12)" : "transparent", color: C.text, fontSize: 20, fontWeight: 600, scale: String(1 - homePress * 0.06) }}>
        <svg width="24" height="24" viewBox="0 0 24 24">
          <path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" fill={C.text} />
        </svg>
        Home
      </div>
      <div style={{ flex: 1, display: "flex", justifyContent: "center" }}>
        <SearchBar t={t} />
      </div>
      <div style={{ width: 120 }} />
    </div>
  );
};

const HomeFeed: React.FC<{ opacity: number }> = ({ opacity }) => (
  <div style={{ position: "absolute", inset: "92px 0 0 0", padding: "36px 44px", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "30px 26px", opacity }}>
    {HOME.map((v, i) => (
      <div key={i} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Thumb hue={v.hue} w={478} h={238} />
        <div style={{ color: C.text, fontSize: 21, fontWeight: 500 }}>{v.title}</div>
        <div style={{ color: C.muted, fontSize: 17, marginTop: -6 }}>{v.channel}</div>
      </div>
    ))}
  </div>
);

const Tag: React.FC<{ good: boolean; o: number; children: React.ReactNode }> = ({ good, o, children }) => (
  <div style={{ alignSelf: "flex-start", marginTop: 2, padding: "2px 9px", borderRadius: 999, background: good ? "rgba(198,244,50,0.14)" : "rgba(255,107,94,0.14)", color: good ? C.accent : C.danger, fontSize: 14, fontWeight: 600, opacity: o }}>
    {children}
  </div>
);

const UpNextRow: React.FC<{ v: Vid; t: number; i: number }> = ({ v, t, i }) => {
  const start = 140 + i * 7;
  const flag = v.on ? 0 : tween(t, start, start + 12);
  const fold = v.on ? 0 : tween(t, start + 22, start + 40);
  const keep = v.on ? tween(t, start, start + 14) : 0;
  return (
    <div style={{ height: 112 * (1 - fold), overflow: "hidden", opacity: 1 - fold }}>
      <div style={{ display: "flex", gap: 16, padding: "10px 0" }}>
        <Thumb hue={v.hue} w={168} h={92} dim={1 - flag * 0.55} />
        <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0, opacity: 1 - flag * 0.5 }}>
          <div style={{ color: C.text, fontSize: 19, fontWeight: 500, lineHeight: 1.25 }}>{v.title}</div>
          <div style={{ color: C.muted, fontSize: 16 }}>{v.channel}</div>
          {v.on ? <Tag good o={keep}>On topic</Tag> : <Tag good={false} o={flag}>{v.tag ? `${v.tag}, skipped` : "Off topic, hidden"}</Tag>}
        </div>
      </div>
    </div>
  );
};

const Watch: React.FC<{ t: number; opacity: number }> = ({ t, opacity }) => {
  const progress = interpolate(t, [130, 290], [0.62, 1], clamp);
  const ended = t >= 290;
  const nextIn = tween(t, 292, 304);
  const swapped = t >= 318;
  const panelIn = tween(t, 150, 175);
  return (
    <div style={{ position: "absolute", inset: "92px 0 0 0", display: "flex", gap: 32, padding: "30px 40px", opacity }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 18 }}>
        <div
          style={{
            height: 540,
            borderRadius: 18,
            position: "relative",
            overflow: "hidden",
            background: swapped
              ? "radial-gradient(90% 90% at 70% 30%, hsl(8 75% 42%), hsl(8 50% 14%) 60%, #050505)"
              : "radial-gradient(90% 90% at 30% 30%, hsl(2 75% 42%), hsl(2 50% 14%) 60%, #050505)",
          }}
        >
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.55)", opacity: ended && !swapped ? nextIn : 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "18px 26px", borderRadius: 16, background: "rgba(20,20,22,0.92)", border: `1px solid ${C.line}`, translate: `0 ${(1 - nextIn) * 16}px` }}>
              <Lock size={26} color={C.accent} />
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ color: C.muted, fontSize: 17 }}>Playing the next match</div>
                <div style={{ color: C.text, fontSize: 24, fontWeight: 600 }}>Tony Stark edit | After Dark</div>
              </div>
            </div>
          </div>
          <div style={{ position: "absolute", left: 24, right: 24, bottom: 22, height: 5, borderRadius: 3, background: "rgba(255,255,255,0.25)" }}>
            <div style={{ width: `${(swapped ? 0.04 : progress) * 100}%`, height: "100%", borderRadius: 3, background: "#ff3b30" }} />
          </div>
        </div>
        <div style={{ color: C.text, fontSize: 30, fontWeight: 700 }}>{swapped ? "Tony Stark edit | After Dark" : "Iron Man edit | Believer 4K"}</div>
        <div style={{ color: C.muted, fontSize: 19 }}>{swapped ? "Marvel Cuts" : "Stark Edits"}</div>
      </div>
      <div style={{ width: 520, display: "flex", flexDirection: "column" }}>
        <div
          style={{
            borderRadius: 18,
            border: `1px solid ${C.line}`,
            background: "radial-gradient(120% 80% at 100% 0%, rgba(198,244,50,0.10), transparent 60%), rgba(255,255,255,0.04)",
            padding: "16px 18px",
            marginBottom: 12,
            opacity: panelIn,
            translate: `0 ${(1 - panelIn) * 14}px`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Pill />
            <div style={{ color: C.text, fontSize: 26, fontWeight: 700 }}>{QUERY}</div>
          </div>
          <div style={{ padding: "8px 18px", borderRadius: 999, background: C.text, color: "#0f0f0f", fontSize: 17, fontWeight: 600 }}>Play next</div>
        </div>
        {UPNEXT.filter((v) => !(swapped && v.title.startsWith("Tony Stark edit"))).map((v, i) => (
          <UpNextRow key={v.title} v={v} t={t} i={i} />
        ))}
      </div>
    </div>
  );
};

const Toast: React.FC<{ t: number; from: number; to: number; text: string; action: string }> = ({ t, from, to, text, action }) => {
  const a = tween(t, from, from + 14) - tween(t, to - 10, to);
  if (a <= 0) return null;
  return (
    <div style={{ position: "absolute", left: 36, bottom: 36, display: "flex", alignItems: "center", gap: 14, padding: "14px 14px 14px 20px", borderRadius: 16, background: "#18181a", boxShadow: "0 18px 50px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.07)", color: C.text, fontSize: 21, opacity: a, translate: `0 ${(1 - a) * 18}px` }}>
      <Lock size={22} color={C.accent} />
      <span>{text}</span>
      <span style={{ padding: "6px 14px", borderRadius: 999, background: "rgba(255,255,255,0.08)", fontSize: 18, fontWeight: 500 }}>{action}</span>
    </div>
  );
};

const Cursor: React.FC<{ t: number }> = ({ t }) => {
  const a = tween(t, 316, 330) - tween(t, 372, 384);
  if (a <= 0) return null;
  const move = tween(t, 316, 338);
  const x = interpolate(move, [0, 1], [760, 100]);
  const y = interpolate(move, [0, 1], [520, 46]);
  const ring = tween(t, 340, 360);
  return (
    <div style={{ position: "absolute", left: x, top: y, opacity: a }}>
      <div style={{ position: "absolute", left: -22, top: -22, width: 44, height: 44, borderRadius: 999, border: `2px solid ${C.accent}`, opacity: t > 340 ? 1 - ring : 0, scale: String(0.6 + ring * 0.9) }} />
      <svg width="30" height="30" viewBox="0 0 24 24">
        <path d="M5 3l14 8-6 1.6L10.5 19z" fill="#fff" stroke="#000" strokeWidth="1.2" strokeLinejoin="round" />
      </svg>
    </div>
  );
};

const CAPTIONS: [number, number, string][] = [
  [22, 128, "Search a topic once."],
  [130, 282, "Up next keeps only real edits. Scene packs, trailers and songs go."],
  [284, 334, "When a video ends, the next match plays."],
  [336, 450, "Go Home and YouTube is back to normal."],
];

const Caption: React.FC<{ t: number }> = ({ t }) => {
  const cur = CAPTIONS.find(([a, b]) => t >= a && t < b);
  if (!cur) return null;
  const [a, b, text] = cur;
  const o = tween(t, a, a + 12) - tween(t, b - 8, b);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 64, textAlign: "center", color: C.text, fontSize: 40, fontWeight: 600, letterSpacing: "-0.01em", opacity: o, translate: `0 ${(1 - o) * 10}px` }}>
      {text}
    </div>
  );
};

const App: React.FC = () => {
  const t = useCurrentFrame();
  const { width } = useVideoConfig();
  const pageIn = tween(t, 0, 20);
  const toWatch = tween(t, 96, 124);
  const toHome = tween(t, 350, 372);
  const homeOpacity = 1 - toWatch + toHome;
  const watchOpacity = toWatch * (1 - toHome);
  const zoom =
    1 +
    0.06 * (tween(t, 10, 60) - tween(t, 96, 130)) +
    0.05 * (tween(t, 136, 170) - tween(t, 270, 300));
  const originX = t < 120 ? "50%" : "88%";
  const originY = t < 120 ? "8%" : "45%";
  return (
    <AbsoluteFill style={{ background: C.bg, fontFamily }}>
      <AbsoluteFill style={{ background: "radial-gradient(60% 50% at 50% 0%, rgba(198,244,50,0.06), transparent 70%)" }} />
      <div
        style={{
          position: "absolute",
          left: (width - PAGE_W) / 2,
          top: 48,
          width: PAGE_W,
          height: PAGE_H,
          borderRadius: 26,
          background: C.page,
          border: `1px solid ${C.line}`,
          boxShadow: "0 40px 120px rgba(0,0,0,0.55)",
          overflow: "hidden",
          opacity: pageIn,
          scale: String(zoom * (0.97 + pageIn * 0.03)),
          transformOrigin: `${originX} ${originY}`,
        }}
      >
        <TopBar t={t} />
        <HomeFeed opacity={Math.min(1, homeOpacity)} />
        <Watch t={t} opacity={watchOpacity} />
        <Toast t={t} from={84} to={200} text={`Locked to “${QUERY}”`} action="Undo" />
        <Toast t={t} from={356} to={450} text="Lock ended, YouTube is back to normal" action="Lock again" />
        <Cursor t={t} />
      </div>
      <Caption t={t} />
    </AbsoluteFill>
  );
};

const Words: React.FC<{ text: string; at: number; size: number; color?: string }> = ({ text, at, size, color = C.text }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ display: "flex", gap: size * 0.26, justifyContent: "center" }}>
      {text.split(" ").map((w, i) => {
        const p = tween(f, at + i * 3, at + i * 3 + 18);
        return (
          <span key={i} style={{ overflow: "hidden", display: "inline-block", paddingBottom: size * 0.12 }}>
            <span style={{ display: "inline-block", fontSize: size, fontWeight: 700, color, letterSpacing: "-0.035em", lineHeight: 1.04, translate: `0 ${(1 - p) * 105}%` }}>{w}</span>
          </span>
        );
      })}
    </div>
  );
};

const Intro: React.FC = () => {
  const f = useCurrentFrame();
  const out = 1 - tween(f, 76, 90);
  const pill = tween(f, 4, 22);
  return (
    <AbsoluteFill style={{ background: C.bg, fontFamily, alignItems: "center", justifyContent: "center", opacity: out }}>
      <AbsoluteFill style={{ background: "radial-gradient(50% 45% at 50% 45%, rgba(198,244,50,0.08), transparent 70%)" }} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30 }}>
        <div style={{ opacity: pill, translate: `0 ${(1 - pill) * 10}px`, display: "flex", alignItems: "center", gap: 12, color: C.muted, fontSize: 30, fontWeight: 500 }}>
          <Lock size={26} color={C.accent} />
          Topic Autoplay for YouTube
        </div>
        <Words text="Search once." at={10} size={150} />
        <Words text="Stay on topic." at={22} size={150} color={C.accent} />
      </div>
    </AbsoluteFill>
  );
};

const Outro: React.FC = () => {
  const f = useCurrentFrame();
  const sub = tween(f, 22, 40);
  return (
    <AbsoluteFill style={{ background: C.bg, fontFamily, alignItems: "center", justifyContent: "center", opacity: tween(f, 0, 14) }}>
      <AbsoluteFill style={{ background: "radial-gradient(50% 45% at 50% 50%, rgba(198,244,50,0.08), transparent 70%)" }} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30 }}>
        <div style={{ width: 96, height: 96, borderRadius: 26, background: C.accent, display: "flex", alignItems: "center", justifyContent: "center", scale: String(0.9 + tween(f, 0, 20) * 0.1) }}>
          <Lock size={50} color={C.accentInk} />
        </div>
        <Words text="Topic Autoplay" at={6} size={120} />
        <div style={{ opacity: sub, translate: `0 ${(1 - sub) * 10}px`, color: C.muted, fontSize: 34, textAlign: "center", lineHeight: 1.45 }}>
          Free and open source, for Brave and Chrome.
          <br />
          <span style={{ color: C.text }}>github.com/XCyrusssss/topic-autoplay-youtube</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const Demo: React.FC = () => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Sequence durationInFrames={3 * fps}>
        <Intro />
      </Sequence>
      <Sequence from={3 * fps} durationInFrames={15 * fps}>
        <App />
      </Sequence>
      <Sequence from={18 * fps} durationInFrames={4 * fps}>
        <Outro />
      </Sequence>
    </AbsoluteFill>
  );
};

export const MyComposition: React.FC = () => (
  <Composition id="Demo" component={Demo} durationInFrames={22 * 30} fps={30} width={1920} height={1080} />
);
