import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type {
  Area,
  AreaColor,
  Block,
  BlockAction,
  BlockInput,
  CalibrationReport,
  Day,
  DayReview,
  PlanResult,
  ReflowResult,
  Task,
  TaskDetail,
  TaskInput,
  TaskStatus,
  User,
  Week,
} from './types';

export const keys = {
  me: ['me'] as const,
  day: (date: string) => ['day', date] as const,
  tasks: (filter: TaskFilter) => ['tasks', filter] as const,
  task: (id: string) => ['task', id] as const,
  areas: (archived: boolean) => ['areas', { archived }] as const,
  review: (date: string) => ['review', date] as const,
  week: (date: string) => ['week', date] as const,
  calibration: ['calibration'] as const,
};

export interface TaskFilter {
  status?: TaskStatus | 'ALL';
  areaId?: string;
  q?: string;
}

/** Planning changes ripple through days, tasks, reviews and insights. */
function useInvalidatePlanning() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      ['day', 'tasks', 'task', 'areas', 'review', 'week', 'calibration'].map((k) =>
        qc.invalidateQueries({ queryKey: [k] }),
      ),
    );
}

export const useMe = () =>
  useQuery({
    queryKey: keys.me,
    queryFn: async () => (await api<{ user: User | null }>('/auth/session')).user,
    retry: false,
    staleTime: 5 * 60_000,
  });

export function useAuth() {
  const qc = useQueryClient();
  const onSignedIn = (data: { user: User }) => {
    qc.clear();
    qc.setQueryData(keys.me, data.user);
  };
  return {
    login: useMutation({
      mutationFn: (body: { email: string; password: string }) =>
        api<{ user: User }>('/auth/login', { method: 'POST', body }),
      onSuccess: onSignedIn,
    }),
    register: useMutation({
      mutationFn: (body: {
        email: string;
        password: string;
        displayName: string;
        timezone: string;
      }) => api<{ user: User }>('/auth/register', { method: 'POST', body }),
      onSuccess: onSignedIn,
    }),
    logout: useMutation({
      mutationFn: () => api<void>('/auth/logout', { method: 'POST' }),
      onSettled: () => {
        qc.clear();
        qc.setQueryData(keys.me, null);
      },
    }),
  };
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  const invalidate = useInvalidatePlanning();
  return useMutation({
    mutationFn: (body: Partial<Omit<User, 'id' | 'email' | 'createdAt'>>) =>
      api<User>('/auth/me', { method: 'PATCH', body }),
    onSuccess: (user) => {
      qc.setQueryData(keys.me, user);
      void invalidate();
    },
  });
}

export const useDay = (date: string) =>
  useQuery({
    queryKey: keys.day(date),
    queryFn: () => api<Day>(`/days/${date}`),
    refetchInterval: 60_000, // "now", missed blocks and free gaps move with the clock
  });

export const useTasks = (filter: TaskFilter = {}) =>
  useQuery({
    queryKey: keys.tasks(filter),
    queryFn: () => {
      const params = new URLSearchParams();
      if (filter.status) params.set('status', filter.status);
      if (filter.areaId) params.set('areaId', filter.areaId);
      if (filter.q) params.set('q', filter.q);
      const qs = params.toString();
      return api<Task[]>(`/tasks${qs ? `?${qs}` : ''}`);
    },
  });

export const useTask = (id: string) =>
  useQuery({ queryKey: keys.task(id), queryFn: () => api<TaskDetail>(`/tasks/${id}`) });

export const useAreas = (archived = false) =>
  useQuery({
    queryKey: keys.areas(archived),
    queryFn: () => api<Area[]>(`/areas${archived ? '?includeArchived=true' : ''}`),
  });

export const useReview = (date: string) =>
  useQuery({ queryKey: keys.review(date), queryFn: () => api<DayReview>(`/days/${date}/review`) });

export const useWeek = (date: string) =>
  useQuery({ queryKey: keys.week(date), queryFn: () => api<Week>(`/insights/week?date=${date}`) });

export const useCalibration = () =>
  useQuery({
    queryKey: keys.calibration,
    queryFn: () => api<CalibrationReport>('/insights/calibration'),
  });

export function useTaskMutations() {
  const invalidate = useInvalidatePlanning();
  const opts = { onSuccess: () => invalidate() };
  return {
    create: useMutation({
      mutationFn: (body: TaskInput) => api<TaskDetail>('/tasks', { method: 'POST', body }),
      ...opts,
    }),
    update: useMutation({
      mutationFn: ({ id, ...body }: Partial<TaskInput> & { id: string }) =>
        api<TaskDetail>(`/tasks/${id}`, { method: 'PATCH', body }),
      ...opts,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api<void>(`/tasks/${id}`, { method: 'DELETE' }),
      ...opts,
    }),
    transition: useMutation({
      mutationFn: ({ id, action }: { id: string; action: 'complete' | 'drop' | 'reopen' }) =>
        api<TaskDetail>(`/tasks/${id}/${action}`, { method: 'POST' }),
      ...opts,
    }),
  };
}

export function useAreaMutations() {
  const invalidate = useInvalidatePlanning();
  const opts = { onSuccess: () => invalidate() };
  return {
    create: useMutation({
      mutationFn: (body: { name: string; color: AreaColor }) =>
        api<Area>('/areas', { method: 'POST', body }),
      ...opts,
    }),
    update: useMutation({
      mutationFn: ({
        id,
        ...body
      }: {
        id: string;
        name?: string;
        color?: AreaColor;
        archived?: boolean;
      }) => api<Area>(`/areas/${id}`, { method: 'PATCH', body }),
      ...opts,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api<void>(`/areas/${id}`, { method: 'DELETE' }),
      ...opts,
    }),
  };
}

export function useBlockMutations() {
  const invalidate = useInvalidatePlanning();
  const opts = { onSuccess: () => invalidate() };
  return {
    create: useMutation({
      mutationFn: (body: BlockInput) => api<Block>('/blocks', { method: 'POST', body }),
      ...opts,
    }),
    update: useMutation({
      mutationFn: ({ id, ...body }: Partial<BlockInput> & { id: string }) =>
        api<Block>(`/blocks/${id}`, { method: 'PATCH', body }),
      ...opts,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api<void>(`/blocks/${id}`, { method: 'DELETE' }),
      ...opts,
    }),
    act: useMutation({
      mutationFn: ({
        id,
        action,
        body,
      }: {
        id: string;
        action: BlockAction;
        body?: { actualMinutes?: number; taskDone?: boolean };
      }) => api<Block>(`/blocks/${id}/${action}`, { method: 'POST', body: body ?? {} }),
      ...opts,
    }),
  };
}

export function usePlanning(date: string) {
  const invalidate = useInvalidatePlanning();
  return {
    plan: useMutation({
      mutationFn: (body: { apply?: boolean; taskIds?: string[]; allowSplit?: boolean }) =>
        api<PlanResult>(`/days/${date}/plan`, { method: 'POST', body }),
      onSuccess: (result) => (result.applied ? invalidate() : undefined),
    }),
    reflow: useMutation({
      mutationFn: (body: { apply?: boolean; from?: string }) =>
        api<ReflowResult>(`/days/${date}/reflow`, { method: 'POST', body }),
      onSuccess: (result) => (result.applied ? invalidate() : undefined),
    }),
  };
}
