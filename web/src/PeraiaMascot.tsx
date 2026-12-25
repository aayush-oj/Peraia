import type { CSSProperties } from "react";

type Props = { className?: string };

export default function PeraiaMascot({ className = "" }: Props) {
  return (
    <div className={`peraia-mascot ${className}`} role="img" aria-label="Peraia, your AI companion">
      <svg viewBox="0 0 360 360" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="peraia-shell" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff" />
            <stop offset=".62" stopColor="#f2f1ff" />
            <stop offset="1" stopColor="#c9c9f4" />
          </linearGradient>
          <linearGradient id="peraia-head" x1="0" y1="0" x2=".8" y2="1">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#dfdefb" />
          </linearGradient>
          <linearGradient id="peraia-heart" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#91a3ff" />
            <stop offset="1" stopColor="#666bdc" />
          </linearGradient>
          <filter id="peraia-shadow" x="-40%" y="-40%" width="180%" height="190%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
          <filter id="peraia-glow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <ellipse cx="180" cy="326" rx="104" ry="17" fill="#7372b8" opacity=".13" filter="url(#peraia-shadow)" />
        <g className="mascot-float">
          <path d="M117 250 Q78 261 83 291 Q88 312 118 304 L151 285" fill="url(#peraia-shell)" stroke="#c8c8ee" strokeWidth="3" />
          <path d="M243 250 Q282 261 277 291 Q272 312 242 304 L209 285" fill="url(#peraia-shell)" stroke="#c8c8ee" strokeWidth="3" />
          <path d="M139 286 Q122 310 137 322 Q156 337 171 315 L177 293" fill="#d8d8f7" stroke="#bcbde9" strokeWidth="3" />
          <path d="M221 286 Q238 310 223 322 Q204 337 189 315 L183 293" fill="#d8d8f7" stroke="#bcbde9" strokeWidth="3" />
          <rect x="103" y="166" width="154" height="142" rx="59" fill="url(#peraia-shell)" stroke="#c9c9ec" strokeWidth="3" />
          <path d="M122 192 Q180 169 238 192" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" opacity=".8" />
          <circle cx="180" cy="250" r="34" fill="#e9e8ff" />
          <path d="M180 271 C171 263 153 250 153 237 C153 220 174 216 180 231 C186 216 207 220 207 237 C207 250 189 263 180 271Z" fill="url(#peraia-heart)" filter="url(#peraia-glow)" />
          <path d="M166 238 Q174 228 181 241" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".8" />
          <rect x="156" y="154" width="48" height="18" rx="9" fill="#c6c6ef" />
          <path d="M180 42 L180 26" stroke="#a5a6e5" strokeWidth="7" strokeLinecap="round" />
          <circle cx="180" cy="20" r="11" fill="#8792ee" stroke="#fff" strokeWidth="4" />
          <path d="M86 89 Q68 91 68 115 L68 141 Q68 153 80 153 L96 153" fill="#e9e8ff" stroke="#c6c5ec" strokeWidth="4" />
          <path d="M274 89 Q292 91 292 115 L292 141 Q292 153 280 153 L264 153" fill="#e9e8ff" stroke="#c6c5ec" strokeWidth="4" />
          <rect x="75" y="48" width="210" height="158" rx="64" fill="url(#peraia-head)" stroke="#c3c4ea" strokeWidth="4" />
          <path d="M99 77 Q132 48 182 58" fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" opacity=".85" />
          <g className="mascot-eyes">
            <ellipse cx="133" cy="124" rx="13" ry="19" fill="#626acb" />
            <ellipse cx="227" cy="124" rx="13" ry="19" fill="#626acb" />
            <circle cx="137" cy="117" r="4" fill="#fff" />
            <circle cx="231" cy="117" r="4" fill="#fff" />
          </g>
          <ellipse cx="106" cy="151" rx="13" ry="7" fill="#e9a6c4" opacity=".42" />
          <ellipse cx="254" cy="151" rx="13" ry="7" fill="#e9a6c4" opacity=".42" />
          <path d="M169 160 Q180 171 191 160" fill="none" stroke="#8889ca" strokeWidth="4" strokeLinecap="round" />
          <circle cx="91" cy="95" r="5" fill="#fff" opacity=".8" />
          <circle cx="269" cy="95" r="5" fill="#fff" opacity=".8" />
        </g>
      </svg>
    </div>
  );
}
