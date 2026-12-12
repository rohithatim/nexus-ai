export type Source = {
  id: string;
  name: string;
  page: number;
  text: string;
  image?: string;
};
export type Turn = {
  q: string;
  answer: string;
  sources: Source[];
  chart?: boolean;
};
export const docs: Source[] = [
  {
    id: "rev",
    name: "FY25 Annual Report.pdf",
    page: 12,
    text: "Revenue grew from $12.4M in Q1 to $18.6M in Q4. Q2 contributed $14.2M and Q3 contributed $15.8M. Full-year revenue reached $61M.",
  },
  {
    id: "sales",
    name: "Q4 Sales Review.pdf",
    page: 4,
    text: "Enterprise expansion added $1.9M in Q4. New customer acquisition contributed the remaining $0.9M of sequential revenue growth.",
  },
  {
    id: "mix",
    name: "Customer Mix.png",
    page: 1,
    text: "Enterprise accounts represented 62% of annual revenue. Mid-market customers contributed 26% and small businesses 12%.",
  },
  {
    id: "ops",
    name: "Operations Handbook.pdf",
    page: 8,
    text: "The operations team reviews service reliability weekly. Incident reports are due within two business days.",
  },
];
export const examples: Turn[] = [
  {
    q: "How did revenue change across 2025?",
    answer:
      "Revenue grew 50% from Q1 to Q4, rising from $12.4M to $18.6M. The strongest increase came in Q4, when revenue jumped 17.7% over Q3.",
    sources: docs.slice(0, 2),
    chart: true,
  },
  {
    q: "What drove growth in Q4?",
    answer:
      "Enterprise expansion accounted for $1.9M of the $2.8M increase in Q4. New customers contributed the other $0.9M.",
    sources: [docs[1], docs[0]],
  },
  {
    q: "Which customer segment led sales?",
    answer:
      "Enterprise customers led with 62% of revenue, ahead of mid-market customers at 26% and small businesses at 12%.",
    sources: [docs[2]],
  },
  {
    q: "When are incident reports due?",
    answer:
      "The operations team requires an incident report within two business days.",
    sources: [docs[3]],
  },
];
export function rank(q: string, mode: string) {
  const words = [...new Set(q.toLowerCase().match(/[a-z0-9]+/g) || [])].filter(
    (w) =>
      w.length > 1 &&
      !"the how did what was are which across when in of to and"
        .split(" ")
        .includes(w),
  );
  const synonyms = [
    [
      "sales",
      "revenue",
      "growth",
      "grew",
      "change",
      "2025",
      "fy25",
      "quarterly",
      "trend",
    ],
    ["customer", "customers", "mix", "segment", "accounts"],
    ["q4", "expansion", "drove", "acquisition"],
    ["incident", "due", "reports", "reliability", "operations"],
  ];
  const lists = [false, true].map((expand) =>
    docs
      .map((d) => {
        const tokens = (d.text + " " + d.name)
          .toLowerCase()
          .match(/[a-z0-9]+/g)!;
        return {
          d,
          n: words.reduce(
            (s, w) =>
              s +
              (tokens.includes(w)
                ? 2
                : expand &&
                    synonyms.some(
                      (g) => g.includes(w) && g.some((x) => tokens.includes(x)),
                    )
                  ? 1
                  : 0),
            0,
          ),
        };
      })
      .filter((o) => o.n)
      .sort((a, b) => b.n - a.n)
      .map((o) => o.d),
  );
  return mode === "Keyword"
    ? lists[0]
    : mode === "Expanded"
      ? lists[1]
      : [...new Set(lists.flat())].sort((a, b) => score(b) - score(a));
  function score(d: Source) {
    return lists.reduce(
      (s, l) => s + (l.includes(d) ? 1 / (61 + l.indexOf(d)) : 0),
      0,
    );
  }
}
export function respond(q: string): Turn {
  const match = examples.find((t) => t.q === q);
  if (match) return match;
  const sources = rank(q, "Hybrid");
  return {
    q,
    sources,
    answer: sources.length
      ? "Closest sample excerpt · " + sources[0].text
      : "No matching evidence in the sample documents. Try asking about revenue, customers or incident reports.",
  };
}
