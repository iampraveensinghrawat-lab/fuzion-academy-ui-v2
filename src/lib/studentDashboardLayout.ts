export type DashboardWidgetId =
  | 'online-classes'
  | 'kpi-strip'
  | 'activity-tracker'
  | 'weekly-analytics'
  | 'speaking-drill'
  | 'study-materials'
  | 'active-homework'
  | 'course-progress'
  | 'focus-timer'
  | 'google-business';

export type WidgetSize = 'third' | 'half' | 'full';

export interface DashboardWidgetMeta {
  label: string;
  defaultSize: WidgetSize;
  resizable: boolean;
}

export interface DashboardLayoutState {
  order: DashboardWidgetId[];
  hidden: DashboardWidgetId[];
  sizes: Record<DashboardWidgetId, WidgetSize>;
}

export const WIDGET_SIZE_CLASSES: Record<WidgetSize, string> = {
  third: 'col-span-1 md:col-span-1 lg:col-span-4',
  half: 'col-span-1 md:col-span-1 lg:col-span-6',
  full: 'col-span-1 md:col-span-2 lg:col-span-12',
};

export const WIDGET_SIZE_LABELS: Record<WidgetSize, string> = {
  third: '1/3',
  half: '1/2',
  full: 'Full',
};

export const DASHBOARD_WIDGET_META: Record<DashboardWidgetId, DashboardWidgetMeta> = {
  'online-classes': { label: 'Upcoming Online Classes', defaultSize: 'full', resizable: false },
  'kpi-strip': { label: 'KPI Stats', defaultSize: 'full', resizable: false },
  'activity-tracker': { label: 'Activity & Quizzes', defaultSize: 'full', resizable: false },
  'weekly-analytics': { label: 'Weekly Analytics', defaultSize: 'third', resizable: true },
  'speaking-drill': { label: "Today's Speaking Drill", defaultSize: 'third', resizable: true },
  'study-materials': { label: 'Study Materials', defaultSize: 'third', resizable: true },
  'active-homework': { label: 'Active Homework', defaultSize: 'third', resizable: true },
  'course-progress': { label: 'Course Progress', defaultSize: 'third', resizable: true },
  'focus-timer': { label: 'Focus Timer', defaultSize: 'third', resizable: true },
  'google-business': { label: 'Campus Map & Reviews', defaultSize: 'full', resizable: false },
};

export const ALL_WIDGET_IDS: DashboardWidgetId[] = [
  'online-classes',
  'kpi-strip',
  'activity-tracker',
  'weekly-analytics',
  'speaking-drill',
  'study-materials',
  'active-homework',
  'course-progress',
  'focus-timer',
  'google-business',
];

const ALL_WIDGET_SET = new Set<string>(ALL_WIDGET_IDS);
const VALID_SIZES = new Set<string>(['third', 'half', 'full']);

function buildDefaultSizes(): Record<DashboardWidgetId, WidgetSize> {
  return ALL_WIDGET_IDS.reduce((acc, id) => {
    acc[id] = DASHBOARD_WIDGET_META[id].defaultSize;
    return acc;
  }, {} as Record<DashboardWidgetId, WidgetSize>);
}

export const DEFAULT_DASHBOARD_LAYOUT: DashboardLayoutState = {
  order: [...ALL_WIDGET_IDS],
  hidden: [],
  sizes: buildDefaultSizes(),
};

export function getLayoutStorageKey(userKey?: string | null): string {
  const safeKey = (userKey || 'guest').trim().toLowerCase() || 'guest';
  return `fuzion_student_dashboard_layout_v1:${safeKey}`;
}

export function loadDashboardLayout(userKey?: string | null): DashboardLayoutState {
  if (typeof window === 'undefined') return DEFAULT_DASHBOARD_LAYOUT;
  try {
    const raw = window.localStorage.getItem(getLayoutStorageKey(userKey));
    if (!raw) return DEFAULT_DASHBOARD_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<DashboardLayoutState>;

    const savedOrder = Array.isArray(parsed?.order)
      ? parsed.order.filter((id): id is DashboardWidgetId => typeof id === 'string' && ALL_WIDGET_SET.has(id))
      : [];
    const uniqueOrder = Array.from(new Set(savedOrder));
    for (const id of ALL_WIDGET_IDS) {
      if (!uniqueOrder.includes(id)) uniqueOrder.push(id);
    }

    const savedHidden = Array.isArray(parsed?.hidden)
      ? parsed.hidden.filter((id): id is DashboardWidgetId => typeof id === 'string' && ALL_WIDGET_SET.has(id))
      : [];
    const uniqueHidden = Array.from(new Set(savedHidden));

    const sizes = buildDefaultSizes();
    if (parsed?.sizes && typeof parsed.sizes === 'object') {
      for (const id of ALL_WIDGET_IDS) {
        const candidate = (parsed.sizes as Record<string, unknown>)[id];
        if (
          DASHBOARD_WIDGET_META[id].resizable &&
          typeof candidate === 'string' &&
          VALID_SIZES.has(candidate)
        ) {
          sizes[id] = candidate as WidgetSize;
        }
      }
    }

    return {
      order: uniqueOrder,
      hidden: uniqueHidden,
      sizes,
    };
  } catch {
    return DEFAULT_DASHBOARD_LAYOUT;
  }
}

export function saveDashboardLayout(
  userKey: string | null | undefined,
  state: DashboardLayoutState
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getLayoutStorageKey(userKey), JSON.stringify(state));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function moveWidget(
  order: DashboardWidgetId[],
  fromId: DashboardWidgetId,
  toId: DashboardWidgetId
): DashboardWidgetId[] {
  if (fromId === toId) return order;
  const fromIdx = order.indexOf(fromId);
  const toIdx = order.indexOf(toId);
  if (fromIdx === -1 || toIdx === -1) return order;
  const next = [...order];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function nudgeWidget(
  order: DashboardWidgetId[],
  id: DashboardWidgetId,
  direction: -1 | 1,
  hiddenSet: Set<DashboardWidgetId>
): DashboardWidgetId[] {
  const visible = order.filter((w) => !hiddenSet.has(w));
  const visIdx = visible.indexOf(id);
  if (visIdx === -1) return order;
  const targetVisIdx = visIdx + direction;
  if (targetVisIdx < 0 || targetVisIdx >= visible.length) return order;
  return moveWidget(order, id, visible[targetVisIdx]);
}

export function cycleWidgetSize(current: WidgetSize): WidgetSize {
  if (current === 'third') return 'half';
  if (current === 'half') return 'full';
  return 'third';
}
