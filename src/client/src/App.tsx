import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, setFailureNoticeText } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

setFailureNoticeText(() => "操作没成功，请稍后再试。");

const FIELDS = actionFields<typeof Actions>();
type Wish = ApiResponse<typeof api, "listWishes">["wishes"][number];

const CATEGORIES: { name: string; color: string }[] = [
  { name: "生活", color: "#C73E2E" },
  { name: "旅行", color: "#2E7DA6" },
  { name: "学习", color: "#5B6ABF" },
  { name: "健康", color: "#3E8E5A" },
  { name: "工作", color: "#8A6D3B" },
  { name: "创作", color: "#B0529B" },
  { name: "关系", color: "#D97742" },
  { name: "体验", color: "#0F766E" },
  { name: "其他", color: "#6B7B76" },
];
const catColor = (name: string) =>
  CATEGORIES.find((c) => c.name === name)?.color ?? "#D99A2B";

type Sheet =
  | { mode: "add"; slot: number | null }
  | { mode: "edit"; wish: Wish }
  | { mode: "complete"; wish: Wish }
  | null;

function todayISO() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function formatDate(iso: string) {
  const [y = "", m = "", d = ""] = iso.split("-");
  return `${y}年${Number(m)}月${Number(d)}日`;
}

export function App() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["wishes"], queryFn: () => api.listWishes({}) });
  const wishes = useMemo(() => query.data?.wishes ?? [], [query.data]);
  const bySlot = useMemo(() => new Map(wishes.map((w) => [w.slot, w])), [wishes]);
  const doneCount = wishes.filter((w) => w.done).length;

  const [filter, setFilter] = useState<string>("全部");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [randomId, setRandomId] = useState<number | null>(null);
  const [randomMsg, setRandomMsg] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["wishes"] });
  const onErr = (e: Error) => setNotice(e.message || "操作没成功，请稍后再试。");

  const reopen = useMutation({
    mutationFn: (id: number) =>
      api.setDone({ id, done: false, completedDate: null, reflection: "" }),
    onSuccess: () => setNotice("已取消完成，感想也一并清除了。"),
    onError: onErr,
    onSettled: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteWish({ id }),
    onSuccess: () => {
      setNotice("已删掉，格子空出来了。");
      setConfirmDeleteId(null);
    },
    onError: onErr,
    onSettled: invalidate,
  });

  const presentCats = useMemo(() => {
    const names = [...new Set(wishes.map((w) => w.category))];
    return names.sort(
      (a, b) =>
        CATEGORIES.findIndex((c) => c.name === a) - CATEGORIES.findIndex((c) => c.name === b),
    );
  }, [wishes]);

  const filtered = wishes.filter((w) => {
    if (filter === "全部") return true;
    if (filter === "未完成") return !w.done;
    if (filter === "已完成") return w.done;
    return w.category === filter;
  });

  const randomWish = randomId !== null ? wishes.find((w) => w.id === randomId) : undefined;

  function drawRandom() {
    const pool = wishes.filter((w) => !w.done);
    if (pool.length === 0) {
      setRandomId(null);
      setRandomMsg(
        wishes.length === 0
          ? "清单还是空的，先往格子里填几件事，再来抽。"
          : "填进去的事都完成了，没有可抽的了。",
      );
      return;
    }
    setRandomMsg("");
    let pick = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1) {
      while (pick && pick.id === randomId) {
        pick = pool[Math.floor(Math.random() * pool.length)];
      }
    }
    setRandomId(pick?.id ?? null);
  }

  function jumpToWish(w: Wish) {
    setFilter("全部");
    setExpandedId(w.id);
    setRandomId(null);
    requestAnimationFrame(() => {
      document
        .getElementById(`wish-${w.id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16">
        {/* 进度册 */}
        <section className="pt-6">
          <p className="font-serif text-sm tracking-[0.3em] text-[var(--dim)]">2027</p>
          <h1 className="mt-1 font-serif text-3xl font-semibold leading-tight">
            想做的 100 件事
          </h1>
          <div className="mt-5 flex items-end gap-6">
            <div>
              <span className="font-serif text-5xl font-semibold text-[var(--accent)]">
                {doneCount}
              </span>
              <span className="ml-1 text-sm text-[var(--dim)]">已完成</span>
            </div>
            <div className="pb-1 text-sm text-[var(--dim)]">
              已填写 {wishes.length} / 100
              {wishes.length < 100 && <> · 还空着 {100 - wishes.length} 格</>}
              {wishes.length === 100 && <> · 填满了</>}
            </div>
          </div>
          <div
            className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-[var(--border)]"
            role="progressbar"
            aria-label={`已完成 ${doneCount} 件，已填写 ${wishes.length} 件，共 100 件`}
            aria-valuenow={doneCount}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-[#D99A2B]/60 transition-all"
              style={{ width: `${wishes.length}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-[var(--accent)] transition-all"
              style={{ width: `${doneCount}%` }}
            />
          </div>

          {/* 100 格 */}
          <div className="mt-5 grid grid-cols-10 gap-1" aria-label="100 个编号格子">
            {Array.from({ length: 100 }, (_, i) => i + 1).map((slot) => {
              const w = bySlot.get(slot);
              return (
                <button
                  key={slot}
                  type="button"
                  aria-label={
                    w
                      ? `第 ${slot} 格：${w.title}${w.done ? "，已完成" : ""}`
                      : `第 ${slot} 格，空着，点按添加`
                  }
                  onClick={() => (w ? jumpToWish(w) : setSheet({ mode: "add", slot }))}
                  className="flex aspect-square min-h-0 items-center justify-center rounded-[4px] text-[10px] leading-none transition-transform active:scale-95"
                  style={
                    w
                      ? {
                          backgroundColor: w.done ? "var(--accent)" : catColor(w.category),
                          color: "#fff",
                          opacity: w.done ? 1 : 0.82,
                          fontWeight: 600,
                        }
                      : {
                          backgroundColor: "var(--surface)",
                          color: "var(--dim)",
                          border: "1px solid var(--border)",
                        }
                  }
                >
                  {w?.done ? "✓" : slot}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-[var(--dim)]">
            点空格子往里填事，点有颜色的格子跳到那件事；朱红打勾的是已完成的。
          </p>

          <div className="mt-5 flex gap-3">
            <button
              type="button"
              onClick={() => setSheet({ mode: "add", slot: null })}
              disabled={wishes.length >= 100}
              className="flex-1 rounded-full bg-[var(--accent)] px-5 py-3 font-medium text-[var(--on-accent)] disabled:opacity-40"
            >
              ＋ 添加一件
            </button>
            <button
              type="button"
              onClick={drawRandom}
              className="flex-1 rounded-full border border-[var(--accent)] px-5 py-3 font-medium text-[var(--accent)]"
            >
              随机抽一件
            </button>
          </div>

          {(randomWish || randomMsg) && (
            <div className="mt-4 rounded-2xl border-2 border-dashed border-[#D99A2B] bg-[var(--surface)] p-4">
              {randomWish ? (
                <>
                  <p className="text-xs tracking-widest text-[var(--dim)]">
                    抽中了 · 第 {randomWish.slot} 格 · {randomWish.category}
                    {randomWish.targetMonth ? ` · 目标 ${randomWish.targetMonth} 月` : ""}
                  </p>
                  <p className="mt-1 font-serif text-xl font-semibold">{randomWish.title}</p>
                  {randomWish.note && (
                    <p className="mt-1 text-sm text-[var(--dim)]">{randomWish.note}</p>
                  )}
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => jumpToWish(randomWish)}
                      className="rounded-full bg-[#D99A2B] px-4 py-2 text-sm font-medium text-white"
                    >
                      就它了
                    </button>
                    <button
                      type="button"
                      onClick={drawRandom}
                      className="rounded-full border border-[var(--border)] px-4 py-2 text-sm"
                    >
                      再抽一次
                    </button>
                    <button
                      type="button"
                      onClick={() => setRandomId(null)}
                      className="rounded-full px-3 py-2 text-sm text-[var(--dim)]"
                    >
                      收起
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-sm">{randomMsg}</p>
              )}
            </div>
          )}
          {notice && (
            <p role="status" className="mt-3 text-sm text-[var(--dim)]">
              {notice}
            </p>
          )}
        </section>

        {/* 筛选 */}
        <section className="mt-8">
          <div className="flex flex-wrap gap-2" aria-label="按分类筛选">
            {["全部", "未完成", "已完成", ...presentCats].map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={filter === name}
                onClick={() => setFilter(name)}
                className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm"
                style={
                  filter === name
                    ? { backgroundColor: "var(--text)", color: "var(--bg)", fontWeight: 600 }
                    : {
                        backgroundColor: "var(--surface)",
                        color: "var(--dim)",
                        border: "1px solid var(--border)",
                      }
                }
              >
                {presentCats.includes(name) && (
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: catColor(name) }}
                  />
                )}
                {name}
                {name === "全部" && ` ${wishes.length}`}
                {name === "已完成" && ` ${doneCount}`}
                {name === "未完成" && ` ${wishes.length - doneCount}`}
              </button>
            ))}
          </div>
        </section>

        {/* 清单 */}
        <section className="mt-4">
          {query.isPending && <p className="py-10 text-center text-[var(--dim)]">翻开册子…</p>}
          {query.error && (
            <div className="py-10 text-center">
              <p className="text-[var(--dim)]">清单没加载出来。</p>
              <button
                type="button"
                onClick={() => query.refetch()}
                className="mt-3 rounded-full border border-[var(--border)] px-4 py-2 text-sm"
              >
                重新加载
              </button>
            </div>
          )}
          {!query.isPending && !query.error && wishes.length === 0 && (
            <div className="rounded-2xl bg-[var(--surface)] px-5 py-10 text-center">
              <p className="font-serif text-lg">100 个格子还都空着</p>
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                一边为明年打算，一边往里填。先写下第一件吧——
                <br />
                去一个没去过的地方，学一样新东西，或者只是好好睡个懒觉。
              </p>
              <button
                type="button"
                onClick={() => setSheet({ mode: "add", slot: 1 })}
                className="mt-5 rounded-full bg-[var(--accent)] px-5 py-2.5 font-medium text-[var(--on-accent)]"
              >
                写下第 1 件
              </button>
            </div>
          )}
          {!query.isPending && wishes.length > 0 && filtered.length === 0 && (
            <p className="py-10 text-center text-sm text-[var(--dim)]">
              这个筛选下还没有事。
            </p>
          )}
          <ul className="divide-y divide-[var(--border)] rounded-2xl bg-[var(--surface)] px-4">
            {filtered.map((w) => {
              const expanded = expandedId === w.id;
              return (
                <li key={w.id} id={`wish-${w.id}`} className="py-3">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      aria-label={w.done ? `取消完成「${w.title}」` : `完成「${w.title}」`}
                      aria-pressed={w.done}
                      onClick={() =>
                        w.done ? reopen.mutate(w.id) : setSheet({ mode: "complete", wish: w })
                      }
                      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold"
                      style={
                        w.done
                          ? { backgroundColor: "var(--accent)", color: "#fff" }
                          : { border: "1.5px solid var(--border)", color: "transparent" }
                      }
                    >
                      ✓
                    </button>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-label={`第 ${w.slot} 格 ${w.title}，点按${expanded ? "收起" : "展开"}`}
                      onClick={() => setExpandedId(expanded ? null : w.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="flex items-baseline gap-2">
                        <span className="font-serif text-sm text-[var(--dim)]">
                          {String(w.slot).padStart(2, "0")}
                        </span>
                        <span
                          className={`font-medium leading-snug ${w.done ? "text-[var(--dim)] line-through decoration-[var(--accent)]/60" : ""}`}
                        >
                          {w.title}
                        </span>
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-8 text-xs text-[var(--dim)]">
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: catColor(w.category) }}
                        />
                        {w.category}
                        {w.targetMonth && <span>目标 {w.targetMonth} 月</span>}
                        {w.done && w.completedDate && (
                          <span className="text-[var(--accent)]">
                            {formatDate(w.completedDate)} 完成
                          </span>
                        )}
                      </span>
                    </button>
                  </div>

                  {expanded && (
                    <div className="ml-10 mt-2 space-y-2 text-sm">
                      {w.note && <p className="leading-relaxed text-[var(--dim)]">{w.note}</p>}
                      {w.done && w.reflection && (
                        <p className="rounded-xl bg-[var(--bg)] px-3 py-2 leading-relaxed">
                          <span className="mr-1 text-[var(--accent)]">感想</span>
                          {w.reflection}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1">
                        {!w.done && (
                          <button
                            type="button"
                            onClick={() => setSheet({ mode: "complete", wish: w })}
                            className="rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-sm font-medium text-[var(--on-accent)]"
                          >
                            标记完成
                          </button>
                        )}
                        {w.done && (
                          <button
                            type="button"
                            onClick={() => setSheet({ mode: "complete", wish: w })}
                            className="rounded-full border border-[var(--border)] px-3.5 py-1.5 text-sm"
                          >
                            改完成日期 / 感想
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSheet({ mode: "edit", wish: w })}
                          className="rounded-full border border-[var(--border)] px-3.5 py-1.5 text-sm"
                        >
                          编辑
                        </button>
                        {confirmDeleteId === w.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => remove.mutate(w.id)}
                              disabled={remove.isPending}
                              className="rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-sm font-medium text-[var(--on-accent)]"
                            >
                              确认删除
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-full px-3 py-1.5 text-sm text-[var(--dim)]"
                            >
                              不删了
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(w.id)}
                            className="rounded-full px-3 py-1.5 text-sm text-[var(--dim)]"
                          >
                            删除
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </main>

      {sheet && (
        <SheetShell onClose={() => setSheet(null)}>
          {sheet.mode === "complete" ? (
            <CompleteForm
              wish={sheet.wish}
              onDone={() => {
                setSheet(null);
                setNotice(`第 ${sheet.wish.slot} 格盖章完成。`);
                invalidate();
              }}
              onError={onErr}
            />
          ) : (
            <WishForm
              key={sheet.mode === "edit" ? `edit-${sheet.wish.id}` : `add-${sheet.slot ?? "auto"}`}
              initial={sheet.mode === "edit" ? sheet.wish : null}
              slot={sheet.mode === "add" ? sheet.slot : sheet.wish.slot}
              onDone={(msg) => {
                setSheet(null);
                setNotice(msg);
                invalidate();
              }}
              onError={onErr}
            />
          )}
        </SheetShell>
      )}
    </div>
  );
}

function SheetShell({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="关闭"
        onClick={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <div className="relative max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe sm:rounded-3xl">
        {children}
      </div>
    </div>
  );
}

function WishForm({
  initial,
  slot,
  onDone,
  onError,
}: {
  initial: Wish | null;
  slot: number | null;
  onDone: (msg: string) => void;
  onError: (e: Error) => void;
}) {
  const presetNames = CATEGORIES.map((c) => c.name);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState(
    initial && presetNames.includes(initial.category) ? initial.category : "生活",
  );
  const [customCat, setCustomCat] = useState(
    initial && !presetNames.includes(initial.category) ? initial.category : "",
  );
  const [useCustom, setUseCustom] = useState(
    !!initial && !presetNames.includes(initial.category),
  );
  const [month, setMonth] = useState<string>(
    initial?.targetMonth ? String(initial.targetMonth) : "",
  );
  const [note, setNote] = useState(initial?.note ?? "");
  const [titleError, setTitleError] = useState("");

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        title: title.trim(),
        category: useCustom && customCat.trim() ? customCat.trim() : category,
        note: note.trim(),
        targetMonth: month ? Number(month) : null,
      };
      return initial
        ? await api.updateWish({ id: initial.id, ...payload })
        : await api.addWish({ ...payload, slot });
    },
    onSuccess: ({ wish }) =>
      onDone(initial ? "改好了。" : `已填进第 ${wish.slot} 格：${wish.title}`),
    onError,
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setTitleError("先写下想做的事。");
      return;
    }
    setTitleError("");
    save.mutate();
  }

  const inputCls =
    "w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]";
  const labelCls = "mb-1.5 block text-sm font-medium";

  return (
    <form onSubmit={submit}>
      <h2 className="font-serif text-xl font-semibold">
        {initial
          ? `编辑第 ${initial.slot} 格`
          : slot !== null
            ? `填进第 ${slot} 格`
            : "添加一件想做的事"}
      </h2>
      <div className="mt-4">
        <label htmlFor="wish-title" className={labelCls}>
          想做的事
        </label>
        <input
          {...FIELDS.addWish.title}
          id="wish-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="比如：去大理住一周"
          className={inputCls}
          autoFocus
        />
        {titleError && <p className="mt-1 text-sm text-[var(--accent)]">{titleError}</p>}
      </div>
      <div className="mt-4">
        <span className={labelCls}>分类</span>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => {
            const active = !useCustom && category === c.name;
            return (
              <button
                key={c.name}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCategory(c.name);
                  setUseCustom(false);
                }}
                className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm"
                style={
                  active
                    ? { backgroundColor: c.color, color: "#fff", fontWeight: 600 }
                    : { border: "1px solid var(--border)", color: "var(--dim)" }
                }
              >
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: active ? "#fff" : c.color }}
                />
                {c.name}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={useCustom}
            onClick={() => setUseCustom(true)}
            className="rounded-full px-3.5 py-1.5 text-sm"
            style={
              useCustom
                ? { backgroundColor: "#D99A2B", color: "#fff", fontWeight: 600 }
                : { border: "1px dashed var(--border)", color: "var(--dim)" }
            }
          >
            自定义…
          </button>
        </div>
        {useCustom && (
          <input
            {...FIELDS.addWish.category}
            aria-label="自定义分类"
            value={customCat}
            onChange={(e) => setCustomCat(e.target.value)}
            placeholder="写个分类名，比如：家庭"
            className={`${inputCls} mt-2`}
          />
        )}
      </div>
      <div className="mt-4">
        <label htmlFor="wish-month" className={labelCls}>
          目标月份
        </label>
        <select
          id="wish-month"
          aria-label="目标月份"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className={inputCls}
        >
          <option value="">不限月份</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <option key={m} value={m}>
              2027 年 {m} 月
            </option>
          ))}
        </select>
      </div>
      <div className="mt-4">
        <label htmlFor="wish-note" className={labelCls}>
          备注（可选）
        </label>
        <textarea
          {...FIELDS.addWish.note}
          id="wish-note"
          aria-label="备注"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="为什么想做、和谁一起、要准备什么…"
          rows={3}
          className={`${inputCls} resize-none`}
        />
      </div>
      <button
        type="submit"
        disabled={save.isPending}
        className="mt-5 w-full rounded-full bg-[var(--accent)] py-3 font-medium text-[var(--on-accent)] disabled:opacity-50"
      >
        {save.isPending ? "保存中…" : initial ? "保存修改" : "填进格子里"}
      </button>
    </form>
  );
}

function CompleteForm({
  wish,
  onDone,
  onError,
}: {
  wish: Wish;
  onDone: () => void;
  onError: (e: Error) => void;
}) {
  const [date, setDate] = useState(wish.completedDate ?? todayISO());
  const [reflection, setReflection] = useState(wish.reflection);
  const save = useMutation({
    mutationFn: () =>
      api.setDone({
        id: wish.id,
        done: true,
        completedDate: date || null,
        reflection: reflection.trim(),
      }),
    onSuccess: onDone,
    onError,
  });
  const inputCls =
    "w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 rotate-[-6deg] items-center justify-center rounded-full border-2 border-[var(--accent)] font-serif text-lg font-bold text-[var(--accent)]">
          ✓
        </span>
        <div>
          <h2 className="font-serif text-xl font-semibold leading-snug">{wish.title}</h2>
          <p className="mt-0.5 text-sm text-[var(--dim)]">
            第 {wish.slot} 格 · {wish.category}
            {wish.done ? " · 修改完成记录" : " · 完成了，盖个章"}
          </p>
        </div>
      </div>
      <div className="mt-4">
        <label htmlFor="done-date" className="mb-1.5 block text-sm font-medium">
          完成日期
        </label>
        <input
          id="done-date"
          aria-label="完成日期"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className={inputCls}
        />
      </div>
      <div className="mt-4">
        <label htmlFor="done-reflection" className="mb-1.5 block text-sm font-medium">
          感想（可选）
        </label>
        <textarea
          {...FIELDS.setDone.reflection}
          id="done-reflection"
          aria-label="感想"
          value={reflection}
          onChange={(e) => setReflection(e.target.value)}
          placeholder="做完是什么感觉？有什么想记住的…"
          rows={3}
          className={`${inputCls} resize-none`}
        />
      </div>
      <button
        type="submit"
        disabled={save.isPending}
        className="mt-5 w-full rounded-full bg-[var(--accent)] py-3 font-medium text-[var(--on-accent)] disabled:opacity-50"
      >
        {save.isPending ? "保存中…" : wish.done ? "保存" : "盖章完成"}
      </button>
    </form>
  );
}
