import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

const wishSchema = z.object({
  id: z.number(),
  slot: z.number(),
  title: z.string(),
  category: z.string(),
  note: z.string(),
  targetMonth: z.number().nullable(),
  done: z.boolean(),
  completedDate: z.string().nullable(),
  reflection: z.string(),
});

type WishRow = typeof schema.wishes.$inferSelect;
function toWish(r: WishRow) {
  return {
    id: r.id,
    slot: r.slot,
    title: r.title,
    category: r.category,
    note: r.note,
    targetMonth: r.targetMonth,
    done: r.done === 1,
    completedDate: r.completedDate,
    reflection: r.reflection,
  };
}

const titleField = z.string().trim().min(1, "请填写想做的事").max(80);
const categoryField = z.string().trim().min(1).max(12);
const noteField = z.string().trim().max(300).default("");
const monthField = z.number().int().min(1).max(12).nullable().default(null);

export const Actions = {
  listWishes: defineAction({
    description: "列出 2027 想做的事清单中已填写的全部事项，按编号排序。",
    request: z.object({}),
    response: z.object({ wishes: z.array(wishSchema) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.wishes).orderBy(asc(schema.wishes.slot));
      return { wishes: rows.map(toWish) };
    },
  }),

  addWish: defineAction({
    description: "往清单里添加一件想做的事，可指定 1-100 的编号格子，不指定则放入第一个空位。",
    request: z.object({
      title: titleField,
      category: categoryField,
      note: noteField,
      targetMonth: monthField,
      slot: z.number().int().min(1).max(100).nullable().default(null),
    }),
    response: z.object({ wish: wishSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.wishes);
      const taken = new Set(rows.map((r) => r.slot));
      let slot = args.slot;
      if (slot !== null && taken.has(slot)) {
        throw new Error(`第 ${slot} 号格子已经有事了，换一个空位吧。`);
      }
      if (slot === null) {
        slot = Array.from({ length: 100 }, (_, i) => i + 1).find((n) => !taken.has(n)) ?? null;
        if (slot === null) throw new Error("100 个格子已经填满了。");
      }
      const [inserted] = await db
        .insert(schema.wishes)
        .values({
          slot,
          title: args.title,
          category: args.category,
          note: args.note,
          targetMonth: args.targetMonth,
        })
        .returning();
      if (!inserted) throw new Error("添加失败，请重试。");
      ctx.invalidateQueries();
      return { wish: toWish(inserted) };
    },
  }),

  updateWish: defineAction({
    description: "修改一件想做的事的标题、分类、备注或目标月份。",
    request: z.object({
      id: z.number().int().positive(),
      title: titleField,
      category: categoryField,
      note: noteField,
      targetMonth: monthField,
    }),
    response: z.object({ wish: wishSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [updated] = await db
        .update(schema.wishes)
        .set({
          title: args.title,
          category: args.category,
          note: args.note,
          targetMonth: args.targetMonth,
          updatedAt: new Date(),
        })
        .where(eq(schema.wishes.id, args.id))
        .returning();
      if (!updated) throw new Error("这件事不存在了。");
      ctx.invalidateQueries();
      return { wish: toWish(updated) };
    },
  }),

  setDone: defineAction({
    description: "勾选完成一件想做的事并记录完成日期与感想，或取消完成。",
    request: z.object({
      id: z.number().int().positive(),
      done: z.boolean(),
      completedDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式不对")
        .nullable()
        .default(null),
      reflection: z.string().trim().max(500).default(""),
    }),
    response: z.object({ wish: wishSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [updated] = await db
        .update(schema.wishes)
        .set({
          done: args.done ? 1 : 0,
          completedDate: args.done ? args.completedDate : null,
          reflection: args.done ? args.reflection : "",
          updatedAt: new Date(),
        })
        .where(eq(schema.wishes.id, args.id))
        .returning();
      if (!updated) throw new Error("这件事不存在了。");
      ctx.invalidateQueries();
      return { wish: toWish(updated) };
    },
  }),

  deleteWish: defineAction({
    description: "从清单里删掉一件想做的事，腾出它的编号格子。",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.wishes).where(eq(schema.wishes.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
