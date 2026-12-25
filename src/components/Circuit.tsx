/** 头条下方的印刷电路插图。两侧共用布线，四边引脚围绕芯片中心旋转。 */
export function Circuit() {
  return (
    <div className="lead-circuit" aria-hidden="true">
      <svg viewBox="-340 -110 680 220" fill="none" stroke="currentColor" strokeWidth="1" strokeLinejoin="round">
        <defs>
          <pattern id="board-dots" width="10" height="10" patternUnits="userSpaceOnUse">
            <circle cx="5" cy="5" r=".85" stroke="none" fill="currentColor" />
          </pattern>
          <pattern id="die-lines" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0V4" strokeWidth="1.6" />
          </pattern>
          <g id="board-bus">
            <path d="M44 -30H66L111 -75H187L202 -90H242 M44 -24H71L112 -65H199L214 -80H229
              M44 -18H77L112 -53H153L174 -32H222L249 -59H316
              M44 -12H82L111 -41H149L168 -22H228L254 -48H290
              M44 -6H89L111 -28H143 M44 0H121L133 -12H232L246 2H330
              M44 6H133L148 21H184L198 7H220 M44 12H99L140 53H211L238 26H292
              M44 18H93L139 64H217L245 36H270 M44 24H86L137 75H177
              M44 30H70L108 68H118 M61 44L104 87H151"/>
            <path opacity=".55" d="M169 -50H207L230 -73H285 M244 -19H308L324 -35H340
              M227 61H276L290 47H336 M67 -75H91L110 -94H151 M160 39H199L214 24"/>
            <g fill="var(--paper)" strokeWidth="1.4">
              <circle cx="242" cy="-90" r="3"/><circle cx="229" cy="-80" r="2"/>
              <circle cx="290" cy="-48" r="3"/><circle cx="143" cy="-28" r="3"/>
              <circle cx="220" cy="7" r="3"/><circle cx="270" cy="36" r="2"/>
              <circle cx="177" cy="75" r="3"/><circle cx="118" cy="68" r="2"/>
              <circle cx="151" cy="87" r="2"/><circle cx="169" cy="-50" r="2"/>
              <circle cx="160" cy="39" r="2"/>
            </g>
          </g>
          <g id="board-pins" strokeWidth="2">
            {Array.from({ length: 11 }, (_, i) => <path key={i} d={`M36 ${(i - 5) * 6}h9`} />)}
          </g>
        </defs>
        <rect x="-340" y="-103" width="680" height="206" fill="url(#board-dots)" opacity=".34" stroke="none" />
        <g opacity=".72">
          <use href="#board-bus" />
          <use href="#board-bus" transform="rotate(180)" />
          <path d="M-24 -44V-62L-46 -84H-76 M-12 -44V-73L-31 -92H-54 M0 -44V-92 M12 -44V-69L32 -89H48 M24 -44V-59L44 -79
                   M24 44V62L46 84H76 M12 44V73L31 92H54 M0 44V92 M-12 44V69L-32 89H-48 M-24 44V59L-44 79" />
        </g>
        <g className="board-signal">
          <path d="M-44 18H-77L-112 53H-153L-174 32H-222L-249 59H-277 M44 -12H82L111 -41H149L168 -22H228L254 -48H268" />
          <g fill="currentColor">
            <circle cx="-277" cy="59" r="3"/><circle cx="-153" cy="53" r="2.5"/>
            <circle cx="268" cy="-48" r="3"/><circle cx="111" cy="-41" r="2.5"/>
            <circle cx="0" cy="92" r="2"/><circle cx="0" cy="-92" r="2"/>
          </g>
        </g>
        <g strokeWidth="1.4">
          {[0, 90, 180, 270].map(angle => <use key={angle} href="#board-pins" transform={`rotate(${angle})`} />)}
          <path d="M-29 -36H36V36H-36V-29Z" fill="var(--paper)" />
          <rect x="-29" y="-29" width="58" height="58" rx="2" />
          <circle cx="-24" cy="-24" r="1.4" fill="currentColor" />
          <path d="M-52 -40V-52H-40 M40 -52H52V-40 M52 40V52H40 M-40 52H-52V40" />
        </g>
        <g className="board-signal" fill="url(#die-lines)">
          <rect x="-17" y="-17" width="21" height="21" />
          <rect x="8" y="-17" width="9" height="21" />
          <rect x="-17" y="8" width="34" height="9" />
        </g>
      </svg>
    </div>
  )
}
