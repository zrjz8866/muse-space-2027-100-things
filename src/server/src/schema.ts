import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const wishes = sqliteTable("wishes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slot: integer("slot").notNull().unique(),
  title: text("title").notNull(),
  category: text("category").notNull().default("生活"),
  note: text("note").notNull().default(""),
  targetMonth: integer("target_month"),
  done: integer("done").notNull().default(0),
  completedDate: text("completed_date"),
  reflection: text("reflection").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
