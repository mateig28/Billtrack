import { useLoad } from './api';

/** Friend requests and shared items waiting for you. */
export function useFriendsBadge(): number {
  return useLoad<{ count: number }>('/social/badge', 30_000).data?.count ?? 0;
}
