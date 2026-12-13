/** The editor is one static route for all workflows so it can be cached for offline use. */
export const editorHref = (workflowId: string) => `/workflows/edit?id=${encodeURIComponent(workflowId)}`;
