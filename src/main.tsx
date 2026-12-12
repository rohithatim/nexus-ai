import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUp,
  ArrowUpRight,
  Plus,
  MessageSquare,
  Files,
  SlidersHorizontal,
  PanelLeft,
  ChevronRight,
  Copy,
  Check,
  FileText,
  BookOpen,
  Paperclip,
  Trash2,
  Search,
  LoaderCircle,
} from "lucide-react";
import {
  docs,
  examples,
  respond,
  rank,
  type Source,
  type Turn,
} from "./sample";
import { Mark, Trend, Evidence } from "./visuals";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/manrope/index.css";
import "./style.css";
const env = import.meta.env;
const api = env.VITE_API_URL;
const configured = api && env.VITE_SUPABASE_URL && env.VITE_SUPABASE_KEY;
type Doc = { id: string; name: string; status: string };
function App() {
  const [tab, T] = useState("Assistant"),
    [turns, A] = useState<Turn[]>([examples[0]]),
    [q, Q] = useState(""),
    [search, S] = useState("quarterly revenue growth"),
    [items, I] = useState(examples[0].sources),
    [selected, D] = useState(0),
    [open, O] = useState(innerWidth > 1060),
    [nav, N] = useState(innerWidth > 800),
    [busy, B] = useState(false),
    [err, E] = useState(""),
    [copied, C] = useState(-1),
    [token, K] = useState(""),
    [library, L] = useState<Doc[]>([]),
    [results, R] = useState<Record<string, Source[]>>({}),
    [login, G] = useState(false);
  const signedUser = useRef("");
  const end = useRef<HTMLDivElement>(null);
  async function auth() {
    return (await import("./auth")).client;
  }
  async function request(path: string, options: RequestInit = {}) {
    const account = signedUser.current;
    const res = await fetch(api + path, {
      ...options,
      headers: { Authorization: "Bearer " + token, ...options.headers },
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw Error(
        typeof data.detail === "string"
          ? data.detail
          : "Request failed (" + res.status + ")",
      );
    }
    const result = await res.json();
    if (account !== signedUser.current) throw Error("Session changed");
    return result;
  }
  function view(s: Source[], i = 0) {
    I(s);
    D(i);
    O(!!s.length);
  }
  function go(name: string) {
    T(name);
    E("");
    O(false);
    if (innerWidth <= 800) N(false);
  }
  function reset() {
    go("Assistant");
    A([]);
    Q("");
  }
  useEffect(() => {
    if (configured)
      void auth().then((client) =>
        client.auth.onAuthStateChange((_, session) => {
          const next = session?.user.id || "";
          K(session?.access_token || "");
          if (signedUser.current !== next) {
            signedUser.current = next;
            reset();
            L([]);
            R({});
            I([]);
            S("");
            G(false);
            if (!next) {
              A([examples[0]]);
              I(examples[0].sources);
            }
          }
        }),
      );
  }, []);
  useEffect(() => {
    if (!token) return;
    let on = true;
    const load = () =>
      request("/documents")
        .then((d) => {
          if (on) L(d);
        })
        .catch((e) => {
          if (on) E(e.message);
        });
    load();
    const timer = setInterval(load, 15000);
    return () => {
      on = false;
      clearInterval(timer);
    };
  }, [token]);
  async function run(f: () => Promise<void>) {
    if (busy) return;
    B(true);
    E("");
    try {
      await f();
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
    }
  }
  function ask(text: string) {
    if (!text.trim()) return;
    go("Assistant");
    Q("");
    void run(async () => {
      const t: Turn = token
        ? await request("/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question: text, previous: turns.at(-1)?.q }),
          })
        : respond(text);
      A((old) => [...old, t]);
      I(t.sources);
      D(0);
      O(innerWidth > 1060 && !!t.sources.length);
      setTimeout(() => end.current?.scrollIntoView({ block: "end" }), 50);
    });
  }
  const modes = token
    ? ["Keyword", "Semantic", "Hybrid"]
    : ["Keyword", "Expanded", "Hybrid"];
  return (
    <div className="shell">
      {nav && (
        <nav>
          <div className="brand">
            <Mark />
            Nexus<span>AI</span>
            <button aria-label="Collapse navigation" onClick={() => N(false)}>
              <PanelLeft />
            </button>
          </div>
          <button className="new" onClick={reset}>
            <Plus />
            New chat
          </button>
          {["Assistant", "Knowledge base", "Playground"].map((name, i) => (
            <button
              key={name}
              className={tab === name ? "current" : ""}
              onClick={() => go(name)}
            >
              {[<MessageSquare />, <Files />, <SlidersHorizontal />][i]}
              {name}
            </button>
          ))}
          <label>{token ? "This session" : "Sample questions"}</label>
          {(token ? turns : examples).map((t, i) => (
            <button
              className="recent"
              title={t.q}
              key={i}
              onClick={() => {
                go("Assistant");
                if (!token) A([t]);
                view(t.sources);
              }}
            >
              {t.q}
            </button>
          ))}
          <div className="foot">
            <div className="avatar">{token ? "M" : "D"}</div>
            <div>
              {token ? "My workspace" : "Demo workspace"}
              <small>{token ? "Authenticated" : "Sample documents"}</small>
            </div>
          </div>
          {configured && (
            <button
              disabled={busy}
              onClick={async () =>
                token ? await (await auth()).auth.signOut() : G(true)
              }
            >
              {token ? "Sign out" : "Sign in for uploads"}
            </button>
          )}
        </nav>
      )}
      <main>
        <header className="row">
          <div className="row">
            {!nav && (
              <button aria-label="Open navigation" onClick={() => N(true)}>
                <PanelLeft />
              </button>
            )}
            <span>Workspace</span>
            <ChevronRight size={15} />
            <strong>{tab}</strong>
          </div>
          <button className="badge" onClick={() => G(true)}>
            <i />
            {token ? "Gemini API" : "Sample mode"}
          </button>
        </header>
        {err && <div role="alert">{err}</div>}
        {tab === "Assistant" ? (
          <>
            <section>
              <article>
                {!turns.length && (
                  <>
                    <Mark />
                    <h1>Ask your documents</h1>
                    <p>
                      {token
                        ? "Upload a document in the knowledge base to begin."
                        : "Explore the sample collection with a question below."}
                    </p>
                  </>
                )}
                {turns.map((t, j) => (
                  <div key={j} className="exchange">
                    <div className="question">{t.q}</div>
                    <div className="answerhead">
                      <Mark /> NexusAI
                    </div>
                    <p>
                      {t.chart ? (
                        <>
                          <b>Revenue grew 50%</b>
                          {t.answer.slice(16)}
                        </>
                      ) : (
                        t.answer
                      )}{" "}
                      {t.sources.map((s, i) => (
                        <button
                          className="cite"
                          key={i}
                          title={s.name}
                          onClick={() => view(t.sources, i)}
                        >
                          {i + 1}
                        </button>
                      ))}
                    </p>
                    {t.chart && <Trend />}
                    <div className="tools">
                      {!!t.sources.length && (
                        <button onClick={() => view(t.sources)}>
                          <BookOpen />
                          {t.sources.length} sources
                        </button>
                      )}
                      <button
                        aria-label="Copy answer"
                        onClick={async () => {
                          await navigator.clipboard.writeText(t.answer);
                          C(j);
                          setTimeout(() => C(-1), 1800);
                        }}
                      >
                        {copied === j ? <Check /> : <Copy />}
                      </button>
                    </div>
                  </div>
                ))}
                {busy && <p>Searching your documents…</p>}
                {!token && (
                  <div className="prompts">
                    {examples
                      .filter((t) => t.q !== turns.at(-1)?.q)
                      .slice(0, 2)
                      .map((t) => (
                        <button key={t.q} onClick={() => ask(t.q)}>
                          <ArrowUpRight />
                          {t.q}
                        </button>
                      ))}
                  </div>
                )}
                <div ref={end} />
              </article>
            </section>
            <footer>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  ask(q);
                }}
              >
                <button
                  title="Knowledge base"
                  type="button"
                  onClick={() => go("Knowledge base")}
                >
                  <Paperclip />
                </button>
                <input
                  aria-label="Question"
                  placeholder="Ask about your documents…"
                  value={q}
                  maxLength={800}
                  onChange={(e) => Q(e.target.value)}
                />
                <button
                  disabled={busy}
                  className="send"
                  aria-label="Send question"
                >
                  {busy ? <LoaderCircle /> : <ArrowUp />}
                </button>
              </form>
              <small>
                {token
                  ? "Verify answers against the cited sources."
                  : "Sample answers and keyword search · No live model calls"}
              </small>
            </footer>
          </>
        ) : (
          <section>
            <article>
              <h1>{tab}</h1>
              {tab === "Knowledge base" ? (
                <>
                  <p>
                    {token
                      ? "Only upload public or synthetic data. Free Gemini API inputs may be used to improve Google products."
                      : "Select a document to inspect the evidence behind the sample answers."}
                  </p>
                  {token && (
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      disabled={busy}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file)
                          void run(async () => {
                            const body = new FormData();
                            body.set("file", file);
                            await request("/documents", {
                              method: "POST",
                              body,
                            });
                            L(await request("/documents"));
                          });
                      }}
                    />
                  )}
                  {(token ? library : docs).map((s, i) => (
                    <div key={s.id} className="doc">
                      <button
                        disabled={"status" in s && s.status !== "ready"}
                        onClick={() =>
                          token
                            ? run(async () =>
                                view(await request("/documents/" + s.id)),
                              )
                            : view(docs, i)
                        }
                      >
                        <FileText />
                        {s.name} {"status" in s && <small>{s.status}</small>}
                      </button>
                      {token && (
                        <button
                          title="Delete document"
                          onClick={() =>
                            confirm("Delete this document?") &&
                            run(async () => {
                              await request("/documents/" + s.id, {
                                method: "DELETE",
                              });
                              L(await request("/documents"));
                              A([]);
                              R({});
                              O(false);
                            })
                          }
                        >
                          <Trash2 />
                        </button>
                      )}
                    </div>
                  ))}
                </>
              ) : (
                <>
                  <p>
                    {token
                      ? "Compare full-text, semantic and fused rankings."
                      : "Compare keyword search, synonym expansion and reciprocal rank fusion on four sample documents."}
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (token)
                        void run(async () =>
                          R(
                            await request(
                              "/search?q=" + encodeURIComponent(search),
                            ),
                          ),
                        );
                    }}
                  >
                    <input
                      aria-label="Search"
                      value={search}
                      onChange={(e) => S(e.target.value)}
                    />
                    <button className="send" aria-label="Compare">
                      <Search />
                    </button>
                  </form>
                  {modes.map((m) => (
                    <div key={m}>
                      <h3>{m}</h3>
                      {(token ? results[m] || [] : rank(search, m)).map(
                        (d, i) => (
                          <button
                            className="doc"
                            key={d.id}
                            onClick={() =>
                              token
                                ? run(async () =>
                                    view(await request("/pages/" + d.id)),
                                  )
                                : view([d])
                            }
                          >
                            {i + 1} · {d.name} · p. {d.page}
                          </button>
                        ),
                      )}
                    </div>
                  ))}
                </>
              )}
            </article>
          </section>
        )}
      </main>
      {open && (
        <Evidence
          items={items}
          selected={selected}
          choose={D}
          close={() => O(false)}
        />
      )}
      {login && (
        <dialog open>
          <h2>{token ? "Connected workspace" : "Sample workspace"}</h2>
          <p>
            {token
              ? "Use public or synthetic documents only."
              : "This interactive demo uses curated examples and local keyword matching. No documents are sent to an AI service."}
          </p>
          {configured && !token && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void run(async () => {
                  const { error } = await (
                    await auth()
                  ).auth.signInWithPassword({
                    email: String(f.get("email")),
                    password: String(f.get("password")),
                  });
                  if (error) throw error;
                });
              }}
            >
              <input name="email" type="email" required placeholder="Email" />
              <input
                name="password"
                type="password"
                required
                placeholder="Password"
              />
              <button>Sign in</button>
            </form>
          )}
          {err}
          <button onClick={() => G(false)}>Close</button>
        </dialog>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
