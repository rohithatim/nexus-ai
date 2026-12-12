-- Apply once as the database owner. Do not expose the nexus schema through PostgREST.
create extension if not exists vector;
create schema nexus;
revoke all on schema nexus from public;
create table nexus.documents (
 id uuid primary key, owner_id uuid not null, name text not null, digest text not null,
 payload bytea, status text not null default 'queued' check(status in ('queued','processing','ready','failed')),
 attempts int not null default 0, available timestamptz not null default now(), created timestamptz default now(),
 unique(owner_id,digest),unique(owner_id,id)
);
create index jobs on nexus.documents(available) where status in ('queued','processing');
create table nexus.pages (
 id uuid primary key, owner_id uuid not null, document uuid not null, page int not null,
 body text not null, preview bytea not null, embedding vector(768) not null,
 words tsvector generated always as (to_tsvector('english',body)) stored,
 foreign key(owner_id,document) references nexus.documents(owner_id,id) on delete cascade,
 unique(document,page)
);
create index semantic on nexus.pages using hnsw(embedding vector_cosine_ops);
create index lexical on nexus.pages using gin(words);
create index tenants on nexus.pages(owner_id);
create table nexus.budget (owner_id uuid primary key, bucket date not null, used int not null);
alter table nexus.documents enable row level security;
alter table nexus.pages enable row level security;
alter table nexus.budget enable row level security;
-- No direct client grants or policies. API uses server-only database owner and checks ownership on every query.
