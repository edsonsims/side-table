import { memo, useId } from "react";
import type { Point } from "../src/montreal/catalog";

// Schematic Montréal overview. Vectors stay legible offline; route lines are a separate layer.
export function project([lng, lat]: Point): Point {
  const x = 7800 * (lng + 73.58),
    y = 11100 * (lat - 45.513);
  return [0.65 * x + 0.76 * y, 0.76 * x - 0.65 * y];
}
const shore =
  "M-1900 -1900H1900V-200 Q1000 -220 800 20L660 65 570 70 495 97 397 115 328 142 251 173 201 196 153 212 136 226 128 217 99 231 105 244 78 255 72 244 41 257 44 275 35 278 29 264 8 273 17 290 8 294 0 278 -23 286 -16 305 -26 308 -34 291 -67 303 -122 321 -135 351 -126 407 -200 438 -340 430 -640 546 -1150 490 -1900 520Z";
const mount =
  "M-231 -61 Q-215 -82 -183 -64L-165 -71Q-143 -91 -109 -67L-76 -46 -48 -17 -51 12 -81 30 -98 60 -134 77 -156 63 -175 34 -214 29 -243 4Z";
const park = "M139 -87L198 -71 185 2 121 -14Z";
const ways = [
  "M-950 202L-206 65 -65 64 130 40 402 81 1260 6",
  "M-750 -28L-248 -105 42 -97 773 67",
  "M-990 -184L-462 -158 -264 -198 61 -172 478 -69 880 -116",
  "M-800 266L-361 217 -260 180 -132 142 20 130 183 104 537 101",
  "M-650 430L-365 302 -238 221 -198 212 -115 203 123 157 310 129 828 9",
  "M-761 -227L-240 -274 -40 -255 173 -207 312 -188 779 -276",
  "M-188 630L-161 317 -225 165 -266 6 -304 -245 -396 -980",
  "M-432 549L-493 197 -489 -233 -390 -416 -424 -880",
  "M-69 639L-92 221 -138 69 -178 37 -249 36 -283 -14",
  "M112 206L100 99 125 4 177 -211 292 -832",
  "M46 265L36 55 35 -44 50 -115 94 -311 157 -812",
  "M-2 267L-24 69 -4 8 42 -206 104 -554",
  "M-320 267L-338 97 -364 -111 -322 -205 -228 -427",
  "M280 170L248 114 301 -122 367 -510",
  "M328 155L345 70 479 -387",
  "M427 104L507 -213 611 -758",
  "M-39 -75L-8 -220 -69 -445 -48 -1100",
  "M-770 -361L-404 -342 -229 -378 25 -361 264 -302 655 -410",
  "M-610 344L-399 285 -175 247 33 182 133 155 382 125",
  "M-700 122L-546 98 -409 79 -257 65 -138 101 316 49",
  "M-788 349L-368 245 -65 163 243 124",
  "M-805 -456L-451 -458 -132 -490 163 -422 581 -412",
];
const towers = Array.from({ length: 84 }, (_, i) => {
  const x = ((i * 43) % 217) - 183,
    y = ((i * 59) % 70) + 100 - x * 0.1;
  const w = 3 + (i % 6),
    h = 6 + ((i * 11) % 32);
  return { x, y, w, h };
}).sort((a, b) => a.y - b.y);
function Blocks({ id, rot, day }: { id: string; rot: number; day: boolean }) {
  return (
    <pattern
      id={id}
      width="84"
      height="90"
      patternUnits="userSpaceOnUse"
      patternTransform={"rotate(" + rot + ")"}
    >
      <rect width="84" height="90" fill={day ? "#e6d7be" : "#15202b"} />
      {Array.from({ length: 24 }, (_, i) => {
        const buildings = day
          ? ["#dac5b0", "#faf0d8", "#efcfb0", "#d9d6c4", "#e9dfce", "#c4cfca", "#dbc4af"]
          : ["#27313b", "#32353a", "#303444", "#202d38", "#342f31", "#243039", "#24313f"];
        const w = i % 3 ? 5 : 4;
        return (
          <g key={i} transform={"translate(" + (i % 6) * 14 + " " + Math.floor(i / 6) * 22.5 + ")"}>
            <path
              d="M.5 22V.5H13.8"
              fill="none"
              stroke={day ? "#fffdf3" : i % 4 ? "#635149" : "#806249"}
              strokeWidth=".63"
            />
            <path d="M2 21V4H12V21Z" fill={day ? "#adaea4" : "#0a151d"} />
            <path
              d={`M2 2h${w}v8H2ZM8 2h4v13H8ZM2 11h${w}v8H2ZM8 16h4v3H8Z`}
              fill={buildings[(i * 11) % 7]}
            />
            <path d="M2 2h5M8 16h4" stroke="#987659" strokeWidth=".54" />
            <path
              d={i % 3 ? "M2 10h5M8 15h4" : "M8 2h4M2 19h5"}
              stroke={i % 2 ? "#dda66a" : "#ffe1ab"}
              strokeWidth=".8"
              strokeDasharray="1.1 1.9"
              opacity={i % 4 ? 0.42 : 0.88}
            />
            {i % 4 === 1 && <circle r=".9" cx=".5" cy=".5" fill="#ffc276" />}
          </g>
        );
      })}
      <path d="M0 90V0H84" fill="none" stroke="#be8657" strokeWidth="1.05" opacity=".64" />
    </pattern>
  );
}
export const Atlas = memo(function Atlas({ tilt, day = false }: { tilt: boolean; day?: boolean }) {
  return (
    <svg className="atlas" viewBox="-1100 -910 2200 1820" aria-hidden="true">
      <defs>
        <Blocks day={day} id="blocks" rot={-10} />
        <Blocks day={day} id="blocks2" rot={13} />
        <Blocks day={day} id="blocks3" rot={-21} />
        <clipPath id="land">
          <path d={shore} />
        </clipPath>
        <pattern
          id="ripples"
          width="100"
          height="14"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-20)"
        >
          <path
            d="M5 8h30M44 4h13M70 10h25"
            stroke={day ? "#b1e3db" : "#357386"}
            opacity=".55"
            strokeWidth=".6"
          />
        </pattern>
        <pattern id="trees" width="19" height="15" patternUnits="userSpaceOnUse">
          <rect width="19" height="15" fill={day ? "#9aba86" : "#0c302e"} />
          <path d="M2 7l2-5 2 5M11 12l2-5 2 5M9 3l1-3 2 3" fill={day ? "#6f9d72" : "#286053"} />
        </pattern>
        <radialGradient id="pool">
          <stop stopColor="#c4904a" stopOpacity=".2" />
          <stop offset="1" stopColor="#c4904a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lamp">
          <stop stopColor="#fff2b5" />
          <stop offset=".15" stopColor="#ffb156" stopOpacity=".72" />
          <stop offset=".52" stopColor="#ff741d" stopOpacity=".24" />
          <stop offset="1" stopColor="#ff7022" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fleuve" x1="0" y1="0" x2=".27" y2="1">
          <stop stopColor={day ? "#a0ced0" : "#102938"} />
          <stop offset=".55" stopColor={day ? "#80bcc9" : "#0e3742"} />
          <stop offset="1" stopColor={day ? "#61a1ba" : "#091927"} />
        </linearGradient>
        <pattern id="windows" width="8" height="12" patternUnits="userSpaceOnUse">
          <rect width="8" height="12" fill="#182330" />
          <path d="M1 1h1M4 4h1M7 1h1M1 7h1M4 10h1M7 10h1" stroke="#ffcb78" strokeWidth="1.26" />
          <path d="M1 4h1M4 7h1M7 7h1" stroke="#94c7d9" strokeWidth="1.16" />
        </pattern>
      </defs>
      <rect x="-1100" y="-910" width="2200" height="1820" fill="url(#fleuve)" />
      <rect x="-1100" y="-910" width="2200" height="1820" fill="url(#ripples)" />
      <path d={shore} fill="url(#blocks)" stroke="#d5995e" strokeWidth="3" />
      <g clipPath="url(#land)" fill="none">
        <path d="M-228 -157L-37 15 505 106 741 -900H-231Z" fill="url(#blocks2)" />
        <path d="M-442 167L-220 68 -191 -192 -540 -513 -900 -412 -950 331Z" fill="url(#blocks3)" />
        <path
          d="M-127 282L-245 252 -301 237 -414 245 -598 281 -900 320"
          stroke={day ? "#82b6c7" : "#11303a"}
          strokeWidth="9"
        />
        <path
          d="M-110 298L-151 287 -244 262 -282 244 -376 261"
          stroke={day ? "#8abac2" : "#1b4647"}
          strokeWidth="5"
        />
        <path d={mount} fill="url(#trees)" stroke="#345248" strokeWidth="3" />
        {Array.from({ length: 9 }, (_, i) => (
          <path
            d={mount}
            key={i}
            transform={"translate(" + -14 * i + " " + 1.1 * i + ") scale(" + (1 - 0.1 * i) + ")"}
            stroke="#366153"
            strokeWidth=".63"
            opacity=".75"
          />
        ))}
        <path d={park} fill="url(#trees)" stroke={day ? "#acc689" : "#315d4a"} strokeWidth="2" />
        <path d="M159 -58Q163 -66 170 -57L167 -36Q150 -26 152 -42Z" fill="#14515a" />
        <g fill="url(#trees)">
          <path d="M-366 -182L-293 -197 -282 -144 -354 -128Z" />
          <path d="M306 -270L428 -242 410 -180 290 -202Z" />
          <path d="M-63 16L-47 -51 -19 -45 -31 8Z" />
          <path d="M80 -235L147 -220 137 -173 70 -188Z" />
          <path d="M-350 50l55 -15 18 38 -65 24Z" />
          <path d="M139 -418l100 24 -9 55 -101 -24Z" />
        </g>
        {ways.map((d, i) => (
          <g key={d}>
            <path
              d={d}
              stroke="#e2853b"
              opacity={i % 3 ? 0.14 : 0.25}
              strokeWidth={i % 4 === 0 ? 8 : 4.8}
            />
            <path
              d={d}
              stroke={i % 4 === 0 ? "#f4ad62" : "#bc7c4b"}
              strokeWidth={i % 4 === 0 ? 1.85 : 1.02}
            />
            <path
              d={d}
              stroke="#ffe1a2"
              strokeWidth=".8"
              strokeDasharray={"1 " + (3 + (i % 6))}
              opacity=".88"
            />
            {i % 2 === 0 && (
              <path
                className="headlights"
                d={d}
                stroke="#fff0bb"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeDasharray={`3 ${120 + i * 7}`}
                style={{
                  animationDuration: 9 + i * 0.7 + "s",
                  animationDirection: i % 4 ? "reverse" : "normal",
                }}
              />
            )}
          </g>
        ))}
        <path
          d="M-148 87C-123 62 -161 58 -139 34S-208 -9 -178 -28 -132 -30 -88 10 -44 -17 -58 -53"
          stroke="#688974"
          strokeWidth="1.4"
          strokeDasharray="3 2"
        />
        <ellipse cx="-61" cy="147" rx="242" ry="125" fill="url(#pool)" />
        {Array.from({ length: 124 }, (_, i) => {
          const x = ((i * 557) % 908) - 437,
            y = ((i * 341) % 571) - 298;
          return (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={i % 3 ? 4 : 8}
              opacity={i % 2 ? 0.68 : 0.94}
              fill="url(#lamp)"
            />
          );
        })}
        {tilt &&
          towers.map(({ x, y, w, h }, i) => (
            <g key={i} transform={"translate(" + x + " " + y + ")"}>
              <path
                d={`M0 0l${w} 2 ${w * 0.56} -3V${-h}L0 ${1 - h}Z`}
                fill="#112428"
                stroke="#142426"
              />
              <path d={`M0 0l${w} 2v${-h}l-${w} -2Z`} fill="url(#windows)" />
              <path d={`M0 ${-h}l${w} 2 4 -2 -${w} -2Z`} fill="#786355" />
              <path
                d={`M2 -1v-${h - 3}M${w - 1} -1v-${h - 3}`}
                stroke={w % 3 ? "#ffc668" : "#d4e8ec"}
                strokeDasharray="1 2.6"
                strokeWidth=".8"
              />
            </g>
          ))}
        {tilt && (
          <g transform="translate(-135 -23)">
            <circle cy="-7" r="24" fill="url(#lamp)" />
            <path d="M0 0v-21m-6 6H6" stroke="#ffe8ba" strokeWidth="2.5" />
          </g>
        )}
      </g>
      <path
        d="M190 303L248 217 327 174Q369 185 320 237L256 289 217 332Z"
        fill="url(#trees)"
        stroke="#47605a"
        strokeWidth="2"
      />
      <path
        d="M57 472L193 362 327 276 304 311 224 412 115 484Z"
        fill="url(#trees)"
        stroke="#47605a"
      />
      <path
        d="M-368 910L-320 710 11 588 271 477 576 268 789 149 1100 51V910Z"
        fill="url(#blocks3)"
      />
      <g fill="none">
        <path
          d="M259 94L273 194 320 293 419 412M-149 299L22 611"
          stroke="#22373c"
          strokeWidth="8"
        />
        <path
          d="M259 94L273 194 320 293 419 412M-149 299L22 611"
          stroke="#d79758"
          strokeWidth="3"
        />
        <path
          d="M259 94L273 194 320 293 419 412M-149 299L22 611"
          stroke="#fff3ab"
          strokeWidth="1.9"
          strokeDasharray="1 5"
        />
      </g>
      {tilt && (
        <g transform="translate(273 194) skewX(24)">
          <path d="M-2 2V-36H3V2M-2 92V54H3V92" stroke="#e6a758" strokeWidth="2.3" />
          <path
            d="M0-36Q6 14 0 54M0-36Q-6 14 0 54"
            stroke="#f2b76d"
            fill="none"
            strokeWidth="1.3"
          />
          <circle cy="-36" r="12" fill="url(#lamp)" />
          <circle cy="54" r="12" fill="url(#lamp)" />
        </g>
      )}
      <g
        textAnchor="middle"
        fill="#f2dabe"
        fontFamily="system-ui"
        fontSize="11"
        fontWeight="550"
        letterSpacing="2"
        stroke="#131d29"
        strokeWidth="3.5"
        paintOrder="stroke"
      >
        {(
          [
            [-383, 116, "WESTMOUNT"],
            [-128, 3, "MONT ROYAL"],
            [-55, 169, "CENTRE-VILLE"],
            [125, 173, "VIEUX-MONTRÉAL"],
            [190, 28, "LE PLATEAU"],
            [-117, -194, "MILE END"],
            [226, -265, "ROSEMONT"],
            [73, -358, "PETITE ITALIE"],
            [-265, -210, "OUTREMONT"],
            [-323, 311, "SAINT-HENRI"],
            [-128, 241, "GRIFFINTOWN"],
            [416, -110, "HOCHELAGA"],
            [314, 71, "CENTRE-SUD"],
            [-430, -43, "CÔTE-DES-NEIGES"],
          ] as const
        ).map(([x, y, n]) => (
          <text key={n} x={x} y={y}>
            {n}
          </text>
        ))}
        <text
          x="132"
          y="313"
          transform="rotate(-26 132 313)"
          fontFamily="Georgia"
          fill="#7bbac3"
          fontSize="14"
          stroke="none"
          fontWeight="400"
          fontStyle="italic"
          letterSpacing="2.5"
        >
          Saint-Laurent
        </text>
      </g>
    </svg>
  );
});
export function Portrait({ i, name }: { i: number; name: string }) {
  const id = useId(),
    skin = ["#b9704e", "#ebb68d", "#975136", "#f3c6a0", "#c58860", "#e6ab83"][i % 6];
  return (
    <svg className="portrait" viewBox="0 0 48 48" aria-label={name}>
      <defs>
        <clipPath id={id}>
          <circle cx="24" cy="24" r="24" />
        </clipPath>
        <radialGradient id="lamp">
          <stop stopColor="#fff2b5" />
          <stop offset=".15" stopColor="#ffb156" stopOpacity=".72" />
          <stop offset=".52" stopColor="#ff741d" stopOpacity=".24" />
          <stop offset="1" stopColor="#ff7022" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fleuve" x1="0" y1="0" x2=".27" y2="1">
          <stop stopColor="#102938" />
          <stop offset=".55" stopColor="#0e3742" />
          <stop offset="1" stopColor="#091927" />
        </linearGradient>
        <pattern id="windows" width="8" height="12" patternUnits="userSpaceOnUse">
          <rect width="8" height="12" fill="#182330" />
          <path d="M1 1h1M4 4h1M7 1h1M1 7h1M4 10h1M7 10h1" stroke="#ffcb78" strokeWidth="1.26" />
          <path d="M1 4h1M4 7h1M7 7h1" stroke="#94c7d9" strokeWidth="1.16" />
        </pattern>
      </defs>
      <g clipPath={"url(#" + id + ")"}>
        <rect
          width="48"
          height="48"
          fill={["#ffd69a", "#acdfdf", "#d2b7f0", "#ffdbaa", "#98c6ad", "#eeabc0"][i % 6]}
        />
        {i % 3 === 2 && <path fill="#30202a" d="M4 38Q8 31 6 19C3 -5 45 -1 42 21Q40 31 46 40Z" />}
        <path
          fill={["#213435", "#385769", "#bb4836", "#614f75", "#34564b", "#542838"][i % 6]}
          d="M3 49Q5 33 24 33T45 49"
        />
        <path d="M18 29v6q6 8 12 0v-6" fill={skin} />
        <rect x="11" y="7" width="26" height="27" rx="12" fill={skin} />
        <path
          fill="#352327"
          d={
            i % 3 === 0
              ? "M10 24Q3 1 24 3T37 23L34 13Q18 17 14 13ZM12 23Q24 39 36 23Q35 36 24 36T12 23"
              : i % 3 === 1
                ? "M10 23Q7 17 10 14C0 2 23 5 24 2Q42 2 37 24L32 12Q13 20 14 13Z"
                : "M10 23V10Q22 -3 39 10L38 23Q29 17 26 8Q20 20 10 21Z"
          }
        />
        <g fill="#211923">
          <circle cx="19" cy="21" r="1.25" />
          <circle cx="29" cy="21" r="1.25" />
        </g>
        {i % 3 === 0 && (
          <g stroke="#272027" fill="none" strokeWidth="1.2">
            <circle cx="18.5" cy="21" r="4.4" />
            <circle cx="29.5" cy="21" r="4.4" />
            <path d="M23 20h2" />
          </g>
        )}
        <path
          d="M20 27q4 4 8 0"
          fill="none"
          stroke="#ffead9"
          strokeLinecap="round"
          strokeWidth="1.4"
        />
      </g>
    </svg>
  );
}
