import React, { useState } from 'react';
import { formatPHP } from '../api';
import { CategoryName } from '@chestlist/domain/types';
import { CategoryIcon } from './ui/CategoryIcon';
import { StitchSegmented } from './ui/Segmented';
import { cn } from '../lib/cn';

export interface DonutSlice {
  category: CategoryName;
  categoryId?: string;
  icon?: string;
  amountCentavos: number;
  percentage: number;
  color: string;
}

interface DonutChartProps {
  slices: DonutSlice[];
  totalCentavos: number;
  viewMode?: 'category' | 'subcategory';
  onViewModeChange?: (mode: 'category' | 'subcategory') => void;
  breakdownCategories?: Array<{ id: string; label: string; icon: string }>;
  selectedBreakdownCategoryId?: string;
  onSelectBreakdownCategory?: (catId: string) => void;
  selectedCategoryId?: string | null;
  onSelectCategory?: (categoryId: string | null) => void;
  emptyText?: string;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  slices,
  totalCentavos,
  viewMode,
  onViewModeChange,
  breakdownCategories,
  selectedBreakdownCategoryId,
  onSelectBreakdownCategory,
  selectedCategoryId = null,
  onSelectCategory,
  emptyText,
}) => {
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);
  const [pinnedCategory, setPinnedCategory] = useState<string | null>(null);

  const size = 320;
  const strokeWidth = 34;
  const radius = (size - strokeWidth - 20) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;

  // All active slices sorted descending (legend shows all)
  const activeSlices = [...slices]
    .filter((s) => s.amountCentavos > 0)
    .sort((a, b) => b.amountCentavos - a.amountCentavos);

  // Chart SVG limits slices to top 6, grouping the rest into one 'Others' slice
  const chartSlices: Array<DonutSlice & { chartKey: string }> = (() => {
    if (activeSlices.length <= 6) {
      return activeSlices.map((s) => ({ ...s, chartKey: s.category }));
    }
    const topFive = activeSlices.slice(0, 5).map((s) => ({ ...s, chartKey: s.category }));
    const rest = activeSlices.slice(5);
    const restAmount = rest.reduce((sum, s) => sum + s.amountCentavos, 0);
    const restPercentage =
      totalCentavos > 0
        ? Math.max(1, Math.round((restAmount / totalCentavos) * 100))
        : rest.reduce((sum, s) => sum + s.percentage, 0);
    return [
      ...topFive,
      {
        chartKey: '__chart_grouped_others__',
        category: 'Others',
        icon: '📦',
        amountCentavos: restAmount,
        percentage: restPercentage,
        color: 'var(--c-border-strong)',
      },
    ];
  })();

  const isControlledCategoryMode = Boolean(onSelectCategory) && viewMode !== 'subcategory';

  const controlledSelectedSlice =
    isControlledCategoryMode && selectedCategoryId
      ? activeSlices.find((s) => s.categoryId === selectedCategoryId) || null
      : null;

  const activeCategoryKey =
    hoveredCategory ??
    (isControlledCategoryMode ? (controlledSelectedSlice?.category ?? null) : pinnedCategory);

  const focusedSlice =
    chartSlices.find((s) => s.chartKey === activeCategoryKey) ||
    activeSlices.find((s) => s.category === activeCategoryKey) ||
    null;

  const centerSlice = focusedSlice ?? activeSlices[0] ?? null;

  const handleSliceToggle = (slice: DonutSlice, chartKey?: string) => {
    const key = chartKey ?? slice.category;
    if (isControlledCategoryMode && onSelectCategory) {
      if (slice.categoryId) {
        const nextId = selectedCategoryId === slice.categoryId ? null : slice.categoryId;
        onSelectCategory(nextId);
      } else {
        onSelectCategory(null);
      }
      return;
    }
    setPinnedCategory((prev) => (prev === key ? null : key));
  };

  // Slices draw clockwise starting from top (-90 deg)
  let accumulatedPercent = 0;

  return (
    <div className="flex flex-col items-center w-full">
      <div className="relative flex aspect-square w-full max-w-[212px] items-center justify-center">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="w-full h-full overflow-visible"
          role="img"
          aria-label={
            activeSlices.length > 0
              ? `Spending breakdown totaling ${formatPHP(totalCentavos)} across ${activeSlices.length} ${
                  viewMode === 'subcategory' ? 'subcategories' : 'categories'
                }`
              : 'Empty spending chart'
          }
        >
          <g className="transform -rotate-90 origin-center">
            {/* Base empty ring */}
            <circle
              cx={center}
              cy={center}
              r={radius}
              fill="transparent"
              stroke="var(--color-border)"
              strokeWidth={strokeWidth}
              className="opacity-40"
            />

            {/* Slices drawn clockwise */}
            {chartSlices.length > 0 ? (
              chartSlices.map((slice) => {
                const exactFraction =
                  totalCentavos > 0
                    ? (slice.amountCentavos / totalCentavos) * 100
                    : slice.percentage;
                const strokeDasharray = `${(exactFraction / 100) * circumference} ${circumference}`;
                const strokeDashoffset = -((accumulatedPercent / 100) * circumference);

                const isHighlighted =
                  activeCategoryKey === slice.chartKey ||
                  activeCategoryKey === slice.category ||
                  (Boolean(selectedCategoryId) &&
                    viewMode !== 'subcategory' &&
                    slice.categoryId === selectedCategoryId);
                const isDimmed = Boolean(activeCategoryKey) && !isHighlighted;

                accumulatedPercent += exactFraction;

                return (
                  <circle
                    key={slice.chartKey}
                    cx={center}
                    cy={center}
                    r={radius}
                    fill="transparent"
                    stroke={slice.color}
                    strokeWidth={isHighlighted ? strokeWidth + 5 : strokeWidth}
                    strokeDasharray={strokeDasharray}
                    strokeDashoffset={strokeDashoffset}
                    opacity={isDimmed ? 0.42 : 1}
                    className="transition-[stroke-width,opacity] duration-200 cursor-pointer"
                    style={{ strokeLinecap: 'butt' }}
                    onMouseEnter={() => setHoveredCategory(slice.chartKey)}
                    onMouseLeave={() => setHoveredCategory(null)}
                    onClick={() => handleSliceToggle(slice, slice.chartKey)}
                  />
                );
              })
            ) : (
              <circle
                cx={center}
                cy={center}
                r={radius}
                fill="transparent"
                stroke="var(--color-border)"
                strokeWidth={strokeWidth}
              />
            )}
          </g>
        </svg>

        {/* The centre answers "where did most of it go?"; the total already leads the page. */}
        <div
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-11 text-center"
          aria-live="polite"
        >
          {centerSlice ? (
            <>
              <span className="text-[34px] font-extrabold leading-none tracking-[-0.03em] text-[var(--c-tertiary)] tabular">
                {centerSlice.percentage}%
              </span>
              <span className="mt-1 max-w-full truncate text-[13px] font-semibold text-[var(--c-muted)]">
                {centerSlice.category}
              </span>
            </>
          ) : (
            <span className="text-[13px] font-semibold text-[var(--c-muted)]">Nothing yet</span>
          )}
        </div>
      </div>

      {onViewModeChange && viewMode && (
        <div className="mt-5 flex w-full flex-wrap items-center gap-2">
          <StitchSegmented
            ariaLabel="Show spending by"
            value={viewMode}
            onValueChange={(mode) => {
              setPinnedCategory(null);
              onViewModeChange(mode);
            }}
            options={[
              { value: 'category', label: 'Category' },
              { value: 'subcategory', label: 'Subcategory' },
            ]}
          />

          {viewMode === 'subcategory' &&
            breakdownCategories &&
            breakdownCategories.length > 0 &&
            onSelectBreakdownCategory && (
              <select
                value={selectedBreakdownCategoryId || breakdownCategories[0].id}
                onChange={(e) => {
                  setPinnedCategory(null);
                  onSelectBreakdownCategory(e.target.value);
                }}
                aria-label="Select primary category for subcategory breakdown"
                className="chest-input min-h-[42px] max-w-[190px] px-3 py-2 text-[13px] font-semibold pointer-coarse:min-h-11"
              >
                {breakdownCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            )}
        </div>
      )}

      {activeSlices.length === 0 ? (
        <p className="mt-4 text-center text-[13px] font-medium text-[var(--c-muted)]">
          {emptyText || 'No expenses recorded yet.'}
        </p>
      ) : (
        <>
          <ul className="mt-4 w-full">
            {activeSlices.map((slice, i) => {
              const isSelected = isControlledCategoryMode
                ? Boolean(selectedCategoryId) && slice.categoryId === selectedCategoryId
                : pinnedCategory === slice.category;

              return (
                <li key={slice.category}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onMouseEnter={() => setHoveredCategory(slice.category)}
                    onMouseLeave={() => setHoveredCategory(null)}
                    onFocus={() => setHoveredCategory(slice.category)}
                    onBlur={() => setHoveredCategory(null)}
                    onClick={() => handleSliceToggle(slice)}
                    className={cn(
                      'flex w-full cursor-pointer items-center gap-3 rounded-[14px] px-2 py-2 text-left transition-colors',
                      isSelected ? 'bg-[var(--c-primary-soft)]' : 'hover:bg-[var(--c-soft)]'
                    )}
                  >
                    <span
                      className="chest-cat-tile"
                      style={{ '--cat': slice.color } as React.CSSProperties}
                      aria-hidden="true"
                    >
                      {slice.icon && <CategoryIcon icon={slice.icon} size={22} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3 text-[14px]">
                        <span className="truncate font-semibold text-[var(--c-tertiary)]">
                          {slice.category}
                        </span>
                        <span className="shrink-0 font-bold text-[var(--c-tertiary)] tabular">
                          {formatPHP(slice.amountCentavos)}
                        </span>
                      </span>
                      <span className="mt-1.5 flex items-center gap-2.5">
                        <span className="chest-meter block flex-1 !h-1.5" aria-hidden="true">
                          <span
                            className="chest-meter__fill chest-fill-in block"
                            style={
                              {
                                width: `${slice.percentage}%`,
                                backgroundColor: `color-mix(in oklab, ${slice.color} 80%, var(--c-tertiary))`,
                                '--i': i,
                              } as React.CSSProperties
                            }
                          />
                        </span>
                        <span className="w-9 shrink-0 text-right text-[12px] font-semibold text-[var(--c-muted)] tabular">
                          {slice.percentage}%
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {onSelectCategory && viewMode !== 'subcategory' && (
            <p className="mt-2.5 w-full px-2 text-[12px] font-medium text-[var(--c-muted)]">
              {selectedCategoryId
                ? 'Choose it again to show every expense.'
                : 'Choose a category to see only its expenses.'}
            </p>
          )}
        </>
      )}
    </div>
  );
};
