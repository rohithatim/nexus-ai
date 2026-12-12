import { useState } from "react";
import {
  ArrowUpRight,
  X,
  ChevronRight,
  FileText,
  Image as Picture,
} from "lucide-react";
import type { Source } from "./sample";
export function Mark() {
  return (
    <svg width="31" height="31" viewBox="0 0 32 32" aria-hidden>
      <path
        fill="#008872"
        d="M2 10 16 2l14 8-14 8zM2 15l3-1.7 11 6.3 11-6.3 3 1.7-14 8zM2 20l3-1.7 11 6.3 11-6.3 3 1.7-14 8z"
      />
    </svg>
  );
}
export function Trend() {
  const [active, set] = useState(3);
  return (
    <div className="trend">
      <div className="row">
        <strong>Quarterly revenue</strong>
        <span className="gain">
          <ArrowUpRight size={14} />
          50% Q1–Q4
        </span>
      </div>
      <svg
        viewBox="0 0 540 170"
        style={{ width: "100%", display: "block" }}
        role="img"
        aria-label="Revenue in millions by quarter, 12.4, 14.2, 15.8, 18.6"
      >
        <defs>
          <linearGradient id="wash" x2="0" y2="1">
            <stop stopColor="#39bd9b" stopOpacity=".24" />
            <stop offset="1" stopColor="#39bd9b" stopOpacity=".015" />
          </linearGradient>
        </defs>
        {[20, 17, 14, 11].map((n, i) => (
          <g key={n}>
            <text x="0" y={22 + i * 38}>
              ${n}M
            </text>
            <path
              stroke="#dde6e3"
              strokeDasharray="4 4"
              d={"M48 " + (18 + i * 38) + "h477"}
            />
          </g>
        ))}
        <path d="M63 114 L212 91 L361 71 L510 36 V133 H63Z" fill="url(#wash)" />
        <path
          d="M63 114 L212 91 L361 71 L510 36"
          stroke="#008b72"
          fill="none"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {[114, 91, 71, 36].map((y, i) => (
          <g
            transform={"translate(" + (63 + i * 149) + " 0)"}
            key={i}
            onMouseEnter={() => set(i)}
            onMouseLeave={() => set(3)}
          >
            <rect x="-36" width="70" height="165" fill="transparent" />
            <text textAnchor="middle" y="158">
              Q{i + 1}
            </text>
            <circle
              cy={y}
              r="5"
              stroke="white"
              strokeWidth="2"
              fill="#008b72"
            />
            {i === active && (
              <g
                transform={
                  "translate(" + (i === 3 ? -6 : 0) + " " + (y - 34) + ")"
                }
              >
                <rect x="-29" width="58" height="24" rx="6" fill="#006e5d" />
                <text
                  textAnchor="middle"
                  y="16"
                  style={{ fill: "white", fontWeight: 600 }}
                >
                  ${[12.4, 14.2, 15.8, 18.6][i]}M
                </text>
              </g>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
export function Evidence({
  items,
  selected,
  choose,
  close,
}: {
  items: Source[];
  selected: number;
  choose: (i: number) => void;
  close: () => void;
}) {
  const d = items[selected] || items[0];
  if (!d) return null;
  return (
    <aside>
      <header className="row">
        <strong>
          Sources <em>{items.length}</em>
        </strong>
        <button aria-label="Close sources" onClick={close}>
          <X />
        </button>
      </header>
      {items.map((item, i) => (
        <button
          className={"source " + (item === d ? "chosen" : "")}
          key={item.id}
          onClick={() => choose(i)}
        >
          <span className="file">
            {item.name.endsWith(".png") ? <Picture /> : <FileText />}
          </span>
          <span className="filename">
            {item.name}
            <small>Page {item.page}</small>
          </span>
          <ChevronRight size={16} />
        </button>
      ))}
      <div className="caption">
        Source preview <span>Page {d.page}</span>
      </div>
      {d.image ? (
        <img style={{ width: "100%" }} alt={d.name} src={d.image} />
      ) : (
        <div className="paper">
          <div className="folio">
            ◩ &nbsp; MERIDIAN <span>FY 2025</span>
          </div>
          <h2>
            {{
              rev: "Revenue performance",
              sales: "Growth drivers",
              mix: "Customer mix",
              ops: "Incident reporting",
            }[d.id] || d.name}
          </h2>
          <mark>{d.text}</mark>
          {d.id === "rev" && (
            <>
              <h5>Revenue by quarter · USD millions</h5>
              <div className="bars">
                {[12.4, 14.2, 15.8, 18.6].map((n, i) => (
                  <div key={n} style={{ height: n * 4 }}>
                    <b>{n}</b>
                    <span>Q{i + 1}</span>
                  </div>
                ))}
              </div>
            </>
          )}
          {d.id === "mix" && <div className="pie" />}
          <div className="folio bottom">
            MERIDIAN GROUP <span>{d.page}</span>
          </div>
        </div>
      )}
      {d.image && <p>{d.text}</p>}
    </aside>
  );
}
