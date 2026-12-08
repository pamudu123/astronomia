-- Each paid report comes with its own chat questions (docs/21).
--
-- A question asked on a paid report records that report's order, so its 20 questions are
-- counted per report and work only while that report is open. Questions asked before this
-- change have no order: they count against no report, so every report starts with all 20.
-- Free questions never have an order.

alter table sidera.chat_turns
  add column order_id uuid references sidera.orders (id) on delete cascade;

alter table sidera.chat_turns
  add constraint chat_turns_order_paid check (kind = 'paid' or order_id is null);

create index chat_turns_order on sidera.chat_turns (order_id, created_at) where order_id is not null;
