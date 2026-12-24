create table customers (id integer generated always as identity primary key, name text not null, country text not null, email text not null, created_at date not null);
create table products (id integer generated always as identity primary key, name text not null, price numeric(10,2) not null, stock integer not null);
create table orders (id integer generated always as identity primary key, customer_id integer not null references customers, status text not null, total numeric(10,2) not null, created_at timestamptz not null);
select setseed(0.42);
insert into customers (name, country, email, created_at)
select a.w || ' ' || b.w, (array['Spain','Portugal','France','Germany','Italy','Mexico','Chile','Norway'])[1 + (random()*7)::int], lower(a.w) || '@example.com', date '2024-01-01' + (random()*900)::int
from unnest(array['Aldaba','Borealis','Cantera','Duna','Estuario','Faro','Galerna','Hayedo','Islote','Jara','Karst','Lumbre','Marisma','Niebla','Olmeda','Pedernal']) a(w), unnest(array['Books','Coffee','Supply','Studio','Cycles']) b(w);
insert into products (name, price, stock) select 'Product ' || i, (5 + random()*300)::numeric(10,2), (random()*400)::int from generate_series(1,120) i;
insert into orders (customer_id, status, total, created_at)
select 1 + (random()*random()*79)::int, (array['paid','paid','paid','shipped','refunded'])[1 + (random()*4)::int], (8 + random()*640)::numeric(10,2), timestamptz '2026-12-24' - random() * interval '700 days'
from generate_series(1,600000);
analyze;
