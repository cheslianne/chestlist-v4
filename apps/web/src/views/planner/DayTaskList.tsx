import React, { useRef, useState } from 'react';
import { ArrowUpDown, Check, ChevronDown, ChevronUp, GripVertical } from 'lucide-react';
import { Reorder, useDragControls } from 'motion/react';
import { planTaskArrange, type TaskMove } from '@chestlist/domain/taskList';
import type { PlannerTask } from '@chestlist/domain/types';
import { TaskRow } from '../../components/TaskRow';
import { cn } from '../../lib/cn';

type RowProps = Omit<
  React.ComponentProps<typeof TaskRow>,
  'task' | 'topNumber' | 'bare' | 'moveButtons'
>;
type Zone = 'starred' | 'open';

interface DayTaskListProps {
  label: string;
  /** The day's tasks, already in list order. */
  tasks: PlannerTask[];
  topThree: PlannerTask[];
  /** Off while a category filter hides part of the list. */
  canArrange: boolean;
  /** Saves the new order and reloads. */
  onArrange: (moves: TaskMove[]) => Promise<void>;
  rowProps: RowProps;
}

/** One task she can drag by its grip, or move with the up and down buttons. */
const ArrangeItem: React.FC<{
  task: PlannerTask;
  index: number;
  count: number;
  arranging: boolean;
  onMove: (to: number) => void;
  /** The group's order as text, to tell whether a drag changed it. */
  order: string;
  onDrop: (changed: boolean) => void;
  children: (moveButtons: React.ReactNode) => React.ReactNode;
}> = ({ task, index, count, arranging, order, onMove, onDrop, children }) => {
  const controls = useDragControls();
  const grabbed = useRef(order);
  return (
    <Reorder.Item
      value={task.id}
      dragListener={false}
      dragControls={controls}
      onDragEnd={() => onDrop(grabbed.current !== order)}
      className="at-rule relative flex items-center bg-[var(--c-card-pure)]"
    >
      {count > 1 && (
        <span
          aria-hidden="true"
          data-testid="task-grip"
          title="Drag to arrange"
          onPointerDown={(e) => {
            e.preventDefault();
            grabbed.current = order;
            controls.start(e);
          }}
          className={cn(
            '-ml-2 inline-flex min-h-11 w-6 shrink-0 cursor-grab touch-none items-center justify-center text-[var(--c-muted)] active:cursor-grabbing',
            !arranging && 'max-sm:hidden'
          )}
        >
          <GripVertical className="h-4 w-4" />
        </span>
      )}
      {children(
        arranging ? (
          <span className="-mr-2.5 flex shrink-0 items-center">
            <button
              type="button"
              aria-disabled={index === 0}
              onClick={() => index > 0 && onMove(index - 1)}
              aria-label={`Move up: ${task.title}`}
              className="chest-icon-action aria-disabled:opacity-40"
            >
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-disabled={index === count - 1}
              onClick={() => index < count - 1 && onMove(index + 1)}
              aria-label={`Move down: ${task.title}`}
              className="chest-icon-action aria-disabled:opacity-40"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </span>
        ) : undefined
      )}
    </Reorder.Item>
  );
};

/** One group she can arrange: the starred tasks, or the other open ones. */
const TaskZone: React.FC<{
  rows: PlannerTask[];
  starred: boolean;
  arranging: boolean;
  rowProps: RowProps;
  onDraft: (rows: PlannerTask[]) => void;
  onCommit: (rows: PlannerTask[], movedId: string) => void;
  onUnchanged: () => void;
}> = ({ rows, starred, arranging, rowProps, onDraft, onCommit, onUnchanged }) => {
  if (rows.length === 0) return null;
  const ids = rows.map((t) => t.id);
  return (
    // The group is a list of its own, so it sits in a list item.
    <li className="at-rule">
      <Reorder.Group
        axis="y"
        values={ids}
        onReorder={(next: string[]) =>
          onDraft(next.flatMap((id) => rows.find((t) => t.id === id) ?? []))
        }
        aria-label={starred ? 'Starred tasks' : 'Other open tasks'}
      >
        {rows.map((task, index) => (
          <ArrangeItem
            key={task.id}
            task={task}
            index={index}
            count={rows.length}
            arranging={arranging}
            order={ids.join()}
            onMove={(to) => {
              const next = rows.filter((t) => t.id !== task.id);
              next.splice(to, 0, task);
              onCommit(next, task.id);
            }}
            onDrop={(changed) => (changed ? onCommit(rows, task.id) : onUnchanged())}
          >
            {(moveButtons) => (
              <TaskRow
                task={task}
                bare
                moveButtons={moveButtons}
                topNumber={starred ? index + 1 : undefined}
                {...rowProps}
              />
            )}
          </ArrangeItem>
        ))}
      </Reorder.Group>
    </li>
  );
};

/**
 * The day's tasks (ADR-083): starred ones, then open ones by priority, then done ones. Starred and
 * open tasks are arranged separately, so a star always stays on top.
 */
export const DayTaskList: React.FC<DayTaskListProps> = ({
  label,
  tasks,
  topThree,
  canArrange,
  onArrange,
  rowProps,
}) => {
  const [arrangeOn, setArrangeOn] = useState(false);
  // Shown while a drag or a save is under way, so the list never jumps back.
  const [draft, setDraft] = useState<Partial<Record<Zone, PlannerTask[]>>>({});
  const [status, setStatus] = useState('');
  const saves = useRef<{ last: Promise<void>; pending: number }>({
    last: Promise.resolve(),
    pending: 0,
  });

  const isOpen = (t: PlannerTask) => t.status !== 'done';
  const saved: Record<Zone, PlannerTask[]> = {
    starred: tasks.filter((t) => t.isTopThree && isOpen(t)),
    open: tasks.filter((t) => !t.isTopThree && isOpen(t)),
  };
  const zones = { starred: draft.starred ?? saved.starred, open: draft.open ?? saved.open };
  const somethingToArrange = canArrange && (zones.starred.length > 1 || zones.open.length > 1);
  const arranging = arrangeOn && somethingToArrange;

  const commit = (zone: Zone, ordered: PlannerTask[], movedId: string) => {
    const moves = planTaskArrange(ordered, movedId);
    const at = ordered.findIndex((t) => t.id === movedId);
    if (moves.length === 0 || at < 0) return;
    const byId = new Map(moves.map((m) => [m.id, m]));
    setDraft((d) => ({ ...d, [zone]: ordered.map((t) => ({ ...t, ...byId.get(t.id) })) }));
    setStatus(`${ordered[at].title}, ${at + 1} of ${ordered.length}`);
    // One save at a time, in order; the saved list takes over after the last one.
    const queue = saves.current;
    queue.pending += 1;
    queue.last = queue.last
      .then(() => onArrange(moves))
      .catch(() => {})
      .then(() => {
        queue.pending -= 1;
        if (queue.pending === 0) setDraft({});
      });
  };

  /** A drag that ended where it began: back to the saved list, unless a save is running. */
  const settle = () => {
    if (saves.current.pending === 0) setDraft({});
  };

  const numberOf = (task: PlannerTask) =>
    topThree.findIndex((t) => t.id === task.id) + 1 || undefined;

  const plainRows = (rows: PlannerTask[]) =>
    rows.map((task) => (
      <TaskRow key={task.id} task={task} topNumber={numberOf(task)} {...rowProps} />
    ));

  const zoneProps = (zone: Zone) => ({
    rows: zones[zone],
    starred: zone === 'starred',
    arranging,
    rowProps,
  });

  return (
    <div>
      {somethingToArrange && (
        <div className="flex justify-end">
          <button
            type="button"
            aria-pressed={arranging}
            onClick={() => setArrangeOn((on) => !on)}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-[13px] font-semibold text-[var(--c-tertiary)] pointer-coarse:min-h-11"
          >
            {arranging ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {arranging ? 'Done arranging' : 'Arrange'}
          </button>
        </div>
      )}
      <p className="sr-only" role="status">
        {status}
      </p>
      <ul aria-label={label}>
        {canArrange ? (
          <TaskZone
            {...zoneProps('starred')}
            onDraft={(rows) => setDraft((d) => ({ ...d, starred: rows }))}
            onCommit={(rows, id) => commit('starred', rows, id)}
            onUnchanged={settle}
          />
        ) : (
          plainRows(zones.starred)
        )}
        {plainRows(tasks.filter((t) => t.isTopThree && !isOpen(t)))}
        {canArrange ? (
          <TaskZone
            {...zoneProps('open')}
            onDraft={(rows) => setDraft((d) => ({ ...d, open: rows }))}
            onCommit={(rows, id) => commit('open', rows, id)}
            onUnchanged={settle}
          />
        ) : (
          plainRows(zones.open)
        )}
        {plainRows(tasks.filter((t) => !t.isTopThree && !isOpen(t)))}
      </ul>
    </div>
  );
};
