import { baseApi, unwrap } from "./baseApi.js";

function meetingTagsFromArg(arg) {
  const eventId = arg?.event_id || arg?.eventId;
  if (!eventId) return [];
  return [
    { type: "Level10Meeting", id: eventId },
    { type: "Level10Overview", id: "LIST" },
  ];
}

export const officeTodosApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getOfficeTodos: builder.query({
      query: (params) => ({ url: "/office-todos/", params }),
      transformResponse: unwrap,
      providesTags: (result) =>
        result
          ? [
              ...result.map((t) => ({ type: "OfficeTodo", id: t.id })),
              { type: "OfficeTodo", id: "LIST" },
            ]
          : [{ type: "OfficeTodo", id: "LIST" }],
    }),
    createOfficeTodo: builder.mutation({
      query: (body) => ({ url: "/office-todos/", method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: (_r, _e, body) => [
        { type: "OfficeTodo", id: "LIST" },
        ...meetingTagsFromArg(body),
      ],
    }),
    updateOfficeTodo: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/office-todos/${id}/`, method: "PATCH", body }),
      transformResponse: unwrap,
      invalidatesTags: (_r, _e, arg) => [
        { type: "OfficeTodo", id: arg.id },
        { type: "OfficeTodo", id: "LIST" },
        ...meetingTagsFromArg(arg),
      ],
    }),
    deleteOfficeTodo: builder.mutation({
      query: (id) => ({ url: `/office-todos/${id}/`, method: "DELETE" }),
      invalidatesTags: [{ type: "OfficeTodo", id: "LIST" }, { type: "Level10Overview", id: "LIST" }],
    }),
    getOfficeTodoActivities: builder.query({
      query: (todoId) => `/office-todos/${todoId}/activities/`,
      transformResponse: unwrap,
      providesTags: (_r, _e, todoId) => [{ type: "OfficeTodoActivity", id: todoId }],
    }),
    createOfficeTodoActivity: builder.mutation({
      query: ({ todoId, ...body }) => ({
        url: `/office-todos/${todoId}/activities/`,
        method: "POST",
        body,
      }),
      transformResponse: unwrap,
      invalidatesTags: (_r, _e, arg) => [
        { type: "OfficeTodoActivity", id: arg.todoId },
        { type: "OfficeTodo", id: arg.todoId },
        { type: "OfficeTodo", id: "LIST" },
        ...meetingTagsFromArg(arg),
      ],
    }),
    deleteOfficeTodoActivity: builder.mutation({
      query: ({ todoId, activityId }) => ({
        url: `/office-todos/${todoId}/activities/${activityId}/`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, { todoId }) => [
        { type: "OfficeTodoActivity", id: todoId },
        { type: "OfficeTodo", id: todoId },
        { type: "OfficeTodo", id: "LIST" },
      ],
    }),
  }),
});

export const {
  useGetOfficeTodosQuery,
  useCreateOfficeTodoMutation,
  useUpdateOfficeTodoMutation,
  useDeleteOfficeTodoMutation,
  useGetOfficeTodoActivitiesQuery,
  useCreateOfficeTodoActivityMutation,
  useDeleteOfficeTodoActivityMutation,
} = officeTodosApi;
