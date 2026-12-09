import { baseApi, unwrap } from "./baseApi.js";

/** Poll interval for the bell's unread count (ms). */
export const NOTIFICATION_POLL_MS = 30_000;

/**
 * In-app notifications. Every call is scoped by `module`:
 * "projects" (Project Manager link) or "perfect10" (Perfect 10 link).
 */
export const notificationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getNotificationUnreadCount: builder.query({
      query: (module) => ({ url: "/notifications/unread-count/", params: { module } }),
      transformResponse: unwrap,
      providesTags: (_r, _e, module) => [{ type: "NotificationCount", id: module }],
    }),
    getNotifications: builder.query({
      query: ({ module, limit = 30 }) => ({ url: "/notifications/", params: { module, limit } }),
      transformResponse: unwrap,
      providesTags: (_r, _e, { module }) => [{ type: "Notification", id: module }],
    }),
    markNotificationRead: builder.mutation({
      query: ({ id }) => ({ url: `/notifications/${id}/read/`, method: "POST" }),
      transformResponse: unwrap,
      invalidatesTags: (_r, _e, { module }) => [
        { type: "Notification", id: module },
        { type: "NotificationCount", id: module },
      ],
    }),
    markAllNotificationsRead: builder.mutation({
      query: (module) => ({ url: "/notifications/read-all/", method: "POST", body: { module } }),
      transformResponse: unwrap,
      invalidatesTags: (_r, _e, module) => [
        { type: "Notification", id: module },
        { type: "NotificationCount", id: module },
      ],
    }),
  }),
});

export const {
  useGetNotificationUnreadCountQuery,
  useGetNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
} = notificationsApi;
