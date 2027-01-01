import React, { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { motion } from 'motion/react';
import { ClayIcon } from '../../components/ui';
import { gridHourRange, layoutTimeGrid, manilaMinuteOfDay } from '@chestlist/domain/dayTimeline';
import { activityColor } from '@chestlist/domain/activityHues';
import { formatMinuteOfDay, PRIORITY_META } from '@chestlist/domain/planner';
import type { ExternalCalendarEvent, TimeBlock } from '@chestlist/domain/types';
import { iconForActivity } from '../overview/DayTimeline';
import { springSoft, stagger } from '../../lib/motion';
import { cn } from '../../lib/cn';

const PX_PER_MIN = 1.1;
const SNAP_MIN = 15;
const DAY_START = 0;
const DAY_END = 24 * 60;

/** Snap a pixel drag to whole 15-minute steps. */
export const dragMinutes = (dy: number) => Math.round(dy / PX_PER_MIN / SNAP_MIN) * SNAP_MIN;

/** Keep a moved block inside the day, same length. */
export function clampMove(start: number, end: number, delta: number): [number, number] {
  const len = end - start;
  const s = Math.min(DAY_END - len, Math.max(DAY_START, start + delta));
  return [s, s + len];
}

const subscribeClock = (cb: () => void) => {
  const id = window.setInterval(cb, 30_000);
  return () => window.clearInterval(id);
};
const noop = () => () => {};

interface Item {
  id: string;
  title: string;
  startMinute: number;
  endMinute: number;
  color: string;
  /** Only Urgent and High are worth a label. */
  priority: 'very_high' | 'high' | null;
  done: boolean;
  google: boolean;
  block?: TimeBlock;
}

/**
 * Planner day grid (ADR-055): an hour rail, blocks placed by time, overlapping blocks side by
 * side, Google events dashed, and a "now" line that moves. Tap a block to edit it.
 */
export const TimeGrid: React.FC<{
  blocks: TimeBlock[];
  googleEvents: ExternalCalendarEvent[];
  isToday: boolean;
  onEditBlock: (block: TimeBlock) => void;
  /** Drag a block (mouse or pen) or press ↑ ↓ on it to move it in 15-minute steps. */
  onMoveBlock?: (block: TimeBlock, startMinute: number, endMinute: number) => void;
}> = ({ blocks, googleEvents, isToday, onEditBlock, onMoveBlock }) => {
  const [drag, setDrag] = useState<{ id: string; delta: number } | null>(null);
  const dragStart = useRef<{ id: string; y: number; moved: boolean } | null>(null);
  const now = useSyncExternalStore(
    isToday ? subscribeClock : noop,
    () => (isToday ? manilaMinuteOfDay() : null),
    () => null
  );

  const items: Item[] = useMemo(
    () => [
      ...blocks.map((b) => ({
        id: b.id,
        title: b.title,
        startMinute: b.startMinute,
        endMinute: b.endMinute,
        color: activityColor(b.category, b.title),
        priority: b.priority === 'very_high' || b.priority === 'high' ? b.priority : null,
        done: b.isCompleted,
        google: false,
        block: b,
      })),
      ...googleEvents
        .filter((e) => e.startMinute != null && e.endMinute != null && !e.allDay)
        .map((e) => ({
          id: `g-${e.id}`,
          title: e.title,
          startMinute: e.startMinute as number,
          endMinute: e.endMinute as number,
          color: 'color-mix(in srgb, var(--c-secondary) 55%, var(--c-card-pure))',
          priority: null,
          done: false,
          google: true,
        })),
    ],
    [blocks, googleEvents]
  );

  const placement = useMemo(() => new Map(layoutTimeGrid(items).map((p) => [p.id, p])), [items]);
  const { startHour, endHour } = gridHourRange(items);
  const top = (m: number) => (m - startHour * 60) * PX_PER_MIN;
  const height = (endHour - startHour) * 60 * PX_PER_MIN;
  const hours = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i);

  return (
    <div className="relative py-2" aria-label="Day grid">
      <div className="relative" style={{ height }}>
        {hours.map((h) => (
          <div
            key={h}
            className="absolute inset-x-0 flex items-start gap-2"
            style={{ top: top(h * 60) }}
            aria-hidden="true"
          >
            <span className="w-12 -translate-y-1/2 text-right text-[12px] font-medium text-[var(--c-muted)] tabular">
              {formatMinuteOfDay(h * 60).replace(':00', '')}
            </span>
            <span className="mt-0 h-px flex-1 bg-[var(--c-border-strong)]" />
          </div>
        ))}

        <ol className="absolute inset-y-0 left-14 right-1">
          {items
            .slice()
            .sort((a, b) => a.startMinute - b.startMinute)
            .map((it, i) => {
              const p = placement.get(it.id) ?? { lane: 0, lanes: 1 };
              const offset = drag?.id === it.id ? drag.delta : 0;
              const shownStart = it.startMinute + offset;
              const shownEnd = it.endMinute + offset;
              const h = Math.max(26, (it.endMinute - it.startMinute) * PX_PER_MIN - 3);
              const short = h < 46;
              const label = `${it.title}${it.priority ? ` ${PRIORITY_META[it.priority].shortLabel}` : ''}, ${formatMinuteOfDay(shownStart)} – ${formatMinuteOfDay(shownEnd)}${
                it.google ? ', from Google Calendar' : ''
              }${it.done ? ', done' : ''}`;
              const body = (
                <>
                  <span
                    aria-hidden="true"
                    className="at-block"
                    style={{ '--tape': it.color } as React.CSSProperties}
                  />
                  <span className="flex min-w-0 items-center gap-1.5">
                    {!short && <ClayIcon name={iconForActivity(it.title)} size={18} />}
                    <span
                      className={cn(
                        'truncate text-[14px] font-semibold leading-tight',
                        it.done && 'line-through'
                      )}
                    >
                      {it.title}
                    </span>{' '}
                    {it.priority && (
                      <span
                        className="ml-auto shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none"
                        style={{
                          backgroundColor: PRIORITY_META[it.priority].softBg,
                          color: PRIORITY_META[it.priority].inkColor,
                        }}
                      >
                        {PRIORITY_META[it.priority].shortLabel}
                      </span>
                    )}
                  </span>{' '}
                  {!short && (
                    <span className="block truncate text-[12px] text-[var(--c-tertiary)] tabular">
                      {formatMinuteOfDay(shownStart)} – {formatMinuteOfDay(shownEnd)}
                    </span>
                  )}
                </>
              );
              const style: React.CSSProperties = {
                top: top(shownStart) + 1.5,
                height: h,
                left: `calc(${(p.lane / p.lanes) * 100}% + ${p.lane ? 3 : 0}px)`,
                width: `calc(${100 / p.lanes}% - ${p.lanes > 1 ? 3 : 0}px)`,
              };
              return (
                <motion.li
                  key={it.id}
                  className="absolute"
                  style={{
                    zIndex: drag?.id === it.id ? 5 : undefined,
                    top: style.top,
                    left: style.left,
                    width: style.width,
                    height: style.height,
                  }}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ ...springSoft, delay: stagger(i, 0.05) }}
                >
                  {it.block ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (dragStart.current?.moved) {
                          dragStart.current = null;
                          return;
                        }
                        onEditBlock(it.block as TimeBlock);
                      }}
                      onPointerDown={(e) => {
                        if (!onMoveBlock || e.pointerType === 'touch' || e.button !== 0) return;
                        dragStart.current = { id: it.id, y: e.clientY, moved: false };
                        e.currentTarget.setPointerCapture(e.pointerId);
                      }}
                      onPointerMove={(e) => {
                        const d = dragStart.current;
                        if (!d || d.id !== it.id) return;
                        const delta = dragMinutes(e.clientY - d.y);
                        if (delta !== 0) d.moved = true;
                        const [ns] = clampMove(it.startMinute, it.endMinute, delta);
                        setDrag({ id: it.id, delta: ns - it.startMinute });
                      }}
                      onPointerUp={() => {
                        const d = dragStart.current;
                        const moved = drag?.id === it.id ? drag.delta : 0;
                        setDrag(null);
                        if (!d || !d.moved) {
                          dragStart.current = null;
                          return;
                        }
                        if (moved !== 0 && it.block && onMoveBlock) {
                          onMoveBlock(it.block, it.startMinute + moved, it.endMinute + moved);
                        }
                      }}
                      onPointerCancel={() => {
                        dragStart.current = null;
                        setDrag(null);
                      }}
                      onKeyDown={(e) => {
                        if (!onMoveBlock || !it.block) return;
                        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                        e.preventDefault();
                        const [ns, ne] = clampMove(
                          it.startMinute,
                          it.endMinute,
                          e.key === 'ArrowUp' ? -SNAP_MIN : SNAP_MIN
                        );
                        if (ns !== it.startMinute) onMoveBlock(it.block, ns, ne);
                      }}
                      aria-label={`Edit ${label}`}
                      aria-keyshortcuts={onMoveBlock ? 'ArrowUp ArrowDown' : undefined}
                      title={onMoveBlock ? 'Drag, or press ↑ ↓, to move by 15 minutes' : undefined}
                      className="relative isolate touch-pan-y flex h-full w-full flex-col justify-center px-3.5 text-left text-[var(--c-tertiary)] cursor-pointer outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)]"
                    >
                      {body}
                    </button>
                  ) : (
                    <div
                      aria-label={label}
                      className="relative isolate flex h-full w-full flex-col justify-center border border-dashed border-[var(--c-muted)] px-3.5 text-[var(--c-tertiary)]"
                    >
                      {body}
                    </div>
                  )}
                </motion.li>
              );
            })}
        </ol>

        {now !== null && now >= startHour * 60 && now <= endHour * 60 && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute left-12 right-0 flex items-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, top: top(now) }}
            transition={{ duration: 0.6 }}
          >
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--c-alert)]" />
            <span className="h-0.5 flex-1 bg-[var(--c-alert)]" />
          </motion.div>
        )}
      </div>
      {items.length === 0 && (
        <p className="absolute inset-x-0 top-1/3 text-center text-[13px] font-semibold text-[var(--c-muted)]">
          No blocks yet. Add one above.
        </p>
      )}
    </div>
  );
};
